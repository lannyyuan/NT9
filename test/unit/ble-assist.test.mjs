import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {isPairNotice,enablePairHelp} from '../../server/ble-assist.mjs';
const notice='pkg=com.android.settings channel=bluetooth_notification_channel android.text=String (点按即可与“NT9”配对。) mUpdateTimeMs=123456';
test('only fresh Android Settings NT9 pairing notification',()=>{
 assert.ok(isPairNotice(notice,123455));
 assert.ok(!isPairNotice(notice,123457));
 assert.ok(!isPairNotice(notice.replace('NT9','NT99'),123455));
 assert.ok(!isPairNotice(notice.replace('settings','other'),123455));
});
test('USB assistance only expands notification shade once',async()=>{
 const gw=Object.assign(new EventEmitter(),{port:9909}), calls=[];
 const replies=['abc device usb:1','UsbFfs tcp:9909 tcp:9909','124',notice,'com.android.chrome/Activity',''];
 enablePairHelp(gw,()=>{},async(...a)=>{calls.push(a.at(-1));return replies.shift()},async()=>{});
 gw.emit('ble_setup');gw.emit('ble_setup');await new Promise(r=>setImmediate(r));
 assert.equal(calls.length,6);assert.equal(calls.at(-1),'cmd statusbar expand-notifications');
});
