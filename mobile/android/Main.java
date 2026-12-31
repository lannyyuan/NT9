package app.nt9.remote;

import android.app.Activity;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.os.*;
import android.util.Base64;
import android.view.*;
import android.content.*;
import android.content.pm.ActivityInfo;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.*;

public final class Main extends Activity {
    private WebView view;
    private Radio radio;
    private Dedicated.Hosts hosts;
    private String waiting;
    private int permissionRequest, nextRequest, micRequest;
    private static final String MIC=android.Manifest.permission.RECORD_AUDIO;
    private PermissionRequest capture;
    private Boolean micAnswer;
    private boolean micPreflight, micActive;
    private boolean monitoringAdapter;
    private final BroadcastReceiver adapterState=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            if(!active||!BluetoothAdapter.ACTION_STATE_CHANGED.equals(intent.getAction()))return;
            try{
                BluetoothAdapter adapter=getSystemService(BluetoothManager.class).getAdapter();
                if(adapter!=null&&adapter.isEnabled())js("window.nativeRadioOn?.()");
                else if(radio!=null)lost();
            }catch(SecurityException denied){if(radio!=null)lost();}
        }
    };
    private void monitorAdapter(){
        if(monitoringAdapter)return;
        IntentFilter filter=new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED);
        // Protected system broadcast from the Bluetooth process. Verify actual
        // adapter state instead of trusting the intent payload.
        if(Build.VERSION.SDK_INT>=33)registerReceiver(adapterState,filter,Context.RECEIVER_EXPORTED);
        else registerReceiver(adapterState,filter);
        monitoringAdapter=true;
    }
    private final Handler ui = new Handler(Looper.getMainLooper());

    private String asset(String name) throws IOException {
        try (InputStream in=getAssets().open(name)) {
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];
            for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);
            return out.toString("UTF-8");
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        hosts=new Dedicated.Hosts(getPreferences(0).getInt("lastReadyHost",-1),
            getPreferences(0).getInt("host",0));
        dedicated=getPreferences(0).getBoolean("dedicated",true);
        orientation();
    }
    private boolean dedicated,active,powered,dimmed;
    private final Dedicated input=new Dedicated();
    private final BroadcastReceiver power=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent i){
            powered=i.getIntExtra(BatteryManager.EXTRA_PLUGGED,0)!=0;
            keepScreen();
        }
    };
    private void keepScreen(){
        int flag=WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        if(active&&dedicated&&powered)getWindow().addFlags(flag);
        else getWindow().clearFlags(flag);
    }
    private void orientation(){
        setRequestedOrientation(dedicated?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:
            ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }
    private void bars(){
        int flags=View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
        getWindow().getDecorView().setSystemUiVisibility(active&&dedicated?flags:0);
    }
    private void brightness(boolean low){
        if(low==dimmed)return;
        dimmed=low;
        WindowManager.LayoutParams a=getWindow().getAttributes();
        a.screenBrightness=low?0.03f:WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(a);
    }
    private final Runnable dim=()->{
        if(active&&dedicated&&!micActive&&input.idle()){
            js("window.nativeKey?.(-1,false)");
            brightness(true);
        }
    };
    private void activity(){
        ui.removeCallbacks(dim);
        brightness(false);
        if(active&&dedicated&&!micActive)ui.postDelayed(dim,Dedicated.IDLE_MS);
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        boolean consume=input.touch(action==MotionEvent.ACTION_DOWN,
            action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL,dimmed);
        activity();
        return consume||super.dispatchTouchEvent(e);
    }
    @Override protected void onStart(){
        super.onStart();
        registerReceiver(power,new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    }
    @Override protected void onResume(){
        super.onResume();
        active=true;
        bars();keepScreen();activity();
        if(view==null)show(hosts.startup());
        else js("window.nativeActive?.(true)");
        answerMic();
    }
    private void release(){
        input.cancel();
        js("window.nativeKey?.(-1,false)");
    }
    @Override protected void onPause(){
        active=false;micActive=false;release();activity();keepScreen();
        if(waiting==null&&micRequest==0){
            js("window.nativeActive?.(false)");
            close();
        }
        super.onPause();
    }
    @Override protected void onStop(){
        unregisterReceiver(power);
        if(monitoringAdapter){unregisterReceiver(adapterState);monitoringAdapter=false;}
        dispose();
        super.onStop();
    }
    private final Runnable restore=()->{
        int previous=hosts.fallback();
        if(active&&previous>=0)show(previous);
    };
    private boolean watching;
    private void cancelWatch(){
        ui.removeCallbacks(restore);
        watching=false;
    }
    // Only remembered BLE reconnects get a deadline. A new pairing may need
    // user approval, and opening a manual transport selector isn't a failure.
    private void watchSwitch(){
        if(!watching&&hosts.fallback()>=0){
            watching=true;
            ui.postDelayed(restore,18000);
        }
    }
    private void show(int id) {
        if(!Dedicated.Hosts.valid(id))return;
        dispose();
        hosts.selected=id;generation=0;
        final WebView page=view=new WebView(this);
        WebSettings s=page.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                if(id!=4&&!r.isForMainFrame() && r.getMethod().equals("HEAD") &&
                   r.getUrl().toString().equals("http://localhost:"+(9910+id%2)+"/nt9-link"))return null;
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        page.addJavascriptInterface(new Object(){
            @JavascriptInterface public void post(String json){
                if(json==null||json.length()>1024)return;
                ui.post(()->{
                    if(page!=view)return;
                    try {
                        JSONArray a=new JSONArray(json);
                        String op=a.getString(0);
                        // The OS permission dialog pauses the Activity. Keep
                        // existing BLE handshakes/heartbeats flowing, never audio.
                        boolean heartbeat=micRequest!=0&&radio!=null&&
                            (op.equals("write")||op.equals("notify"));
                        if(!active&&!heartbeat&&!op.equals("close")&&!op.equals("ready"))return;
                        int ticket=a.optInt(2,0);
                        if(op.equals("connect")){
                            if(ticket<=generation)return;
                            generation=ticket;
                        }
                        else if(!Dedicated.accepts(op,ticket,generation))return;
                        command(op,a.getString(1));
                    } catch(Exception e){lost();}
                });
            }
        },"NT9");
        setContentView(page);
        try {
            final String url=asset(id+".url");
            final String origin=url.substring(0,url.indexOf("/r6/"));
            page.setWebChromeClient(new WebChromeClient(){
                @Override public void onPermissionRequest(PermissionRequest request){
                    String[] resources=request.getResources();
                    String source=request.getOrigin().toString();
                    if(page!=view||!active||!url.equals(page.getUrl())||
                       !(origin.equals(source)||(origin+"/").equals(source))||
                       resources.length!=1||!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])||
                       capture!=null||micRequest!=0){
                        request.deny();return;
                    }
                    capture=request;
                    requestMic();
                }
                @Override public void onPermissionRequestCanceled(PermissionRequest request){
                    if(capture==request)capture=null;
                }
            });
            // Slot zero is a valid destination. Encode absence as zero and
            // provide only a presence hint to JS, not an executable script.
            String meta="<meta name=\"nt9-fallback\" content=\""+(hosts.fallback()+1)+"\">";
            String html=asset(id+".html").replace("<head>","<head>"+meta);
            page.loadDataWithBaseURL(url,html,"text/html","UTF-8",url);
        } catch(IOException e){finish();}
    }
    private int nextPermission(){return nextRequest=nextRequest%65534+1;}
    private void requestMic(){
        if(checkSelfPermission(MIC)==0){micAnswer=true;answerMic();return;}
        micRequest=nextPermission();
        try{requestPermissions(new String[]{MIC},micRequest);}
        catch(RuntimeException denied){micAnswer=false;answerMic();}
    }
    // Runtime permission results can arrive before onResume. Never authorize a
    // backgrounded or replaced WebView, even if the OS granted the permission.
    private void answerMic(){
        if(!active||view==null||micAnswer==null)return;
        boolean allow=micAnswer&&checkSelfPermission(MIC)==0;
        PermissionRequest current=capture;
        micAnswer=null;micRequest=0;capture=null;
        if(current!=null){
            if(allow)current.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else current.deny();
        }
        if(micPreflight){
            micPreflight=false;
            js("window.nativeMicPermission?.("+allow+")");
        }
    }
    private void js(String code){if(view!=null)view.evaluateJavascript(code,null);}
    private int generation;
    private void event(String kind,String data){
        js("window.radioEvent?.('"+kind+"',"+JSONObject.quote(data)+","+generation+")");
    }
    private void close(){
        waiting=null;
        Radio old=radio;radio=null;
        if(old!=null)old.stop();
    }
    private void lost(){close();event("lost","");}
    private void dispose(){
        cancelWatch();
        if(capture!=null)capture.deny();
        capture=null;micRequest=0;micAnswer=null;micPreflight=false;micActive=false;
        close();
        if(view!=null){setContentView(new android.view.View(this));view.destroy();view=null;}
    }
    @Override public void onDestroy(){dispose();super.onDestroy();}
    @Override public void onWindowFocusChanged(boolean focus){
        super.onWindowFocusChanged(focus);
        if(!focus)release();else if(active){bars();activity();}
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e){
        int code=e.getKeyCode();
        if(!active)return super.dispatchKeyEvent(e);
        boolean down=e.getAction()==KeyEvent.ACTION_DOWN;
        boolean consume=input.key(code,down,e.getRepeatCount()!=0,dimmed&&code!=KeyEvent.KEYCODE_BACK);
        activity();
        if(consume)return true;
        int k=code-KeyEvent.KEYCODE_F1;
        if(k<0||k>=5)return super.dispatchKeyEvent(e);
        if(!down&&e.getAction()!=KeyEvent.ACTION_UP)return true;
        if(e.isCanceled())js("window.nativeKey?.(-1,false)");
        else if(!down||e.getRepeatCount()==0)js("window.nativeKey?.("+k+","+(e.getAction()==KeyEvent.ACTION_DOWN)+")");
        return true;
    }
    private void command(String op,String arg){
        switch(op){
        case "dedicated":
            dedicated="1".equals(arg);
            getPreferences(0).edit().putBoolean("dedicated",dedicated).apply();
            orientation();bars();keepScreen();activity();
            break;
        case "ready":
            js("window.nativeMode?.("+dedicated+")");
            if(!active)js("window.nativeActive?.(false)");
            break;
        case "host": show(Integer.parseInt(arg));break;
        case "hostReady":
            int slot=Integer.parseInt(arg);
            if(hosts.ready(slot)){
                cancelWatch();
                int startup=hosts.startup();
                getPreferences(0).edit().putInt("lastReadyHost",startup).putInt("host",startup).apply();
                js("window.nt9FallbackSlot=0");
            }
            break;
        case "hostFailed":restore.run();break;
        case "micPermission":
            if(waiting!=null){js("window.nativeMicPermission?.(false)");break;}
            micPreflight=true;
            if(micRequest==0)requestMic();
            break;
        case "micActive":micActive="1".equals(arg);activity();break;
        case "close":close();break;
        case "connect":
            close();
            if(!arg.isEmpty())watchSwitch();
            String[] permissions=Build.VERSION.SDK_INT>=31?
                new String[]{"android.permission.BLUETOOTH_SCAN","android.permission.BLUETOOTH_CONNECT"}:
                new String[]{"android.permission.ACCESS_FINE_LOCATION"};
            for(String p:permissions)if(checkSelfPermission(p)!=0){
                if(!arg.isEmpty()){lost();return;}
                waiting=arg;
                permissionRequest=nextPermission();
                requestPermissions(permissions,permissionRequest);return;
            }
            monitorAdapter();
            radio=new Radio();radio.start(arg);break;
        case "notify":radio.subscribe();break;
        case "write":case "audio":radio.write(Base64.decode(arg,Base64.NO_WRAP),"audio".equals(op));break;
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] p,int[] grant){
        super.onRequestPermissionsResult(code,p,grant);
        if(micRequest!=0&&code==micRequest){
            micAnswer=p.length==1&&MIC.equals(p[0])&&grant.length==1&&grant[0]==0;
            answerMic();return;
        }
        if(waiting==null||code!=permissionRequest)return;
        for(int g:grant)if(g!=0){lost();return;}
        if(grant.length==0){lost();return;}
        try{command("connect",waiting);}catch(Exception e){lost();}
    }
    private static UUID uuid(int n){return UUID.fromString("7a2b110"+n+"-85fe-43a9-bbc4-1e1917499431");}
    private final class Radio extends BluetoothGattCallback {
        BluetoothLeScanner scanner;
        BluetoothGatt gatt;
        BluetoothGattCharacteristic rx,tx;
        int payload=20;
        boolean discovering,subscribing,writing;
        void discover(){
            if(discovering)return;
            discovering=true;
            if(!gatt.discoverServices())lost();
        }
        void onUI(Runnable task){
            ui.post(()->{if(radio==this)try{task.run();}catch(RuntimeException e){lost();}});
        }
        final ScanCallback scan=new ScanCallback(){
            @Override public void onScanResult(int type,ScanResult result){
                onUI(()->{
                    if(scanner==null||result.getScanRecord()==null)return;
                    String name=result.getScanRecord().getDeviceName();
                    if(Dedicated.Hosts.NAMES[hosts.selected].equals(name))open(result.getDevice());
                });
            }
            @Override public void onScanFailed(int error){onUI(Main.this::lost);}
        };
        void start(String id){
            BluetoothAdapter a=getSystemService(BluetoothManager.class).getAdapter();
            if(!a.isEnabled()){lost();return;}
            if(!id.isEmpty()){open(a.getRemoteDevice(id));return;}
            scanner=a.getBluetoothLeScanner();
            ScanFilter f=new ScanFilter.Builder().setServiceUuid(new ParcelUuid(uuid(0))).build();
            scanner.startScan(Collections.singletonList(f),new ScanSettings.Builder()
                .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),scan);
        }
        void open(BluetoothDevice device){
            if(scanner!=null){scanner.stopScan(scan);scanner=null;}
            gatt=device.connectGatt(Main.this,false,this,BluetoothDevice.TRANSPORT_LE);
            if(gatt==null)lost();
        }
        void stop(){
            try{if(scanner!=null)scanner.stopScan(scan);}catch(SecurityException ignored){}
            try{if(gatt!=null){gatt.disconnect();gatt.close();}}catch(SecurityException ignored){}
        }
        @Override public void onConnectionStateChange(BluetoothGatt g,int status,int state){
            onUI(()->{
                if(g!=gatt)return;
                if(status!=0||state==BluetoothProfile.STATE_DISCONNECTED){lost();return;}
                if(state==BluetoothProfile.STATE_CONNECTED&&!discovering){
                    if(!g.requestMtu(247))discover();
                    else ui.postDelayed(()->{if(radio==this)discover();},1200);
                }
            });
        }
        @Override public void onMtuChanged(BluetoothGatt g,int mtu,int status){
            onUI(()->{
                if(g!=gatt)return;
                if(status==0)payload=Math.max(20,Math.min(244,mtu-3));
                discover();
            });
        }
        @Override public void onServiceChanged(BluetoothGatt g){
            onUI(()->{if(g==gatt)lost();});
        }
        @Override public void onServicesDiscovered(BluetoothGatt g,int status){
            onUI(()->{
                if(g!=gatt||rx!=null)return;
                BluetoothGattService s=g.getService(uuid(0));
                if(status!=0||s==null){lost();return;}
                rx=s.getCharacteristic(uuid(1));tx=s.getCharacteristic(uuid(2));
                if(rx==null||tx==null){lost();return;}
                event("ok",g.getDevice().getAddress());
            });
        }
        void subscribe(){
            subscribing=true;
            BluetoothGattDescriptor d=tx.getDescriptor(UUID.fromString("00002902-0000-1000-8000-00805f9b34fb"));
            if(!gatt.setCharacteristicNotification(tx,true)||d==null||
               !d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)||!gatt.writeDescriptor(d))lost();
        }
        @Override public void onDescriptorWrite(BluetoothGatt g,BluetoothGattDescriptor d,int status){
            onUI(()->{
                if(g!=gatt||!subscribing||d.getCharacteristic()!=tx)return;
                subscribing=false;
                if(status!=0){lost();return;}
                if(audioAllowed())event("audio-mtu",String.valueOf(payload));
                event("ok","");
            });
        }
        boolean audioAllowed(){
            return payload>=141&&(rx.getProperties()&BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE)!=0;
        }
        void write(byte[] bytes,boolean audio){
            if(writing||bytes.length==0||bytes.length>payload||(audio&&!audioAllowed())){lost();return;}
            writing=true;
            rx.setWriteType(audio?BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE:
                BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
            if(!rx.setValue(bytes)||!gatt.writeCharacteristic(rx))lost();
        }
        @Override public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int status){
            onUI(()->{
                if(g!=gatt||c!=rx||!writing)return;
                writing=false;
                if(status==0)event("ok",String.valueOf(payload));else lost();
            });
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c){
            onCharacteristicChanged(g,c,c.getValue());
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] data){
            if(data==null)return;
            String value=Base64.encodeToString(data,Base64.NO_WRAP);
            onUI(()->{if(g==gatt&&c==tx)event("data",value);});
        }
    }
}
