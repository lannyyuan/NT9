// Read bounded base64 Opus frames on stdin. Only the named loopback device is eligible.
#include <CoreAudio/CoreAudio.h>
#include <AudioToolbox/AudioToolbox.h>
#include <CoreFoundation/CoreFoundation.h>
#include <opus/opus.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#include <stdatomic.h>
#include <time.h>
#include <unistd.h>
static CFStringRef device(AudioDeviceID *id){
    AudioObjectPropertyAddress a={kAudioHardwarePropertyDevices,kAudioObjectPropertyScopeGlobal,kAudioObjectPropertyElementMain};
    AudioDeviceID ids[128]; UInt32 bytes=sizeof ids;
    if(AudioObjectGetPropertyData(kAudioObjectSystemObject,&a,0,NULL,&bytes,ids))return NULL;
    for(unsigned i=0;i<bytes/sizeof(*ids);i++){
        CFStringRef name=NULL,uid=NULL;UInt32 n=sizeof name;
        a.mSelector=kAudioObjectPropertyName;
        if(AudioObjectGetPropertyData(ids[i],&a,0,NULL,&n,&name)||!name)continue;
        int ok=CFEqual(name,CFSTR("BlackHole 2ch"));CFRelease(name);
        if(!ok)continue;
        a.mSelector=kAudioDevicePropertyDeviceUID;
        if(!AudioObjectGetPropertyData(ids[i],&a,0,NULL,&n,&uid)){*id=ids[i];return uid;}
    }
    return NULL;
}
// HAL selectors are spelled out so this also compiles with the Monterey SDK.
// A running device alone is insufficient: our own output can turn it on.
enum { processList='prs#', bundleID='pbid', processDevices='pdv#',
       runningInput='piri' };
static int readHAL(AudioObjectID id,AudioObjectPropertySelector key,
                   AudioObjectPropertyScope scope,void *value,UInt32 *size){
    AudioObjectPropertyAddress a={key,scope,kAudioObjectPropertyElementMain};
    return AudioObjectGetPropertyData(id,&a,0,NULL,size,value)==0;
}
static int running(AudioObjectID id,AudioObjectPropertySelector key){
    UInt32 flag=0,n=sizeof flag;
    if(!readHAL(id,key,kAudioObjectPropertyScopeGlobal,&flag,&n)||n!=sizeof flag)return -1;
    return flag!=0;
}
// Monterey has no piri. Its pir? stays zero even during a verified read,
// and a duplex BlackHole appears on BOTH lists. Require Doubao's own input
// binding plus live I/O. Never infer capture from BlackHole activity alone.
static int capturing(AudioObjectID proc,AudioDeviceID target){
    AudioObjectPropertyAddress input={runningInput,kAudioObjectPropertyScopeGlobal,kAudioObjectPropertyElementMain};
    int modern=AudioObjectHasProperty(proc,&input);
    if(modern){
        int active=running(proc,runningInput);
        if(active<=0)return active;
    }
    AudioDeviceID ids[128];UInt32 n=sizeof ids;
    if(!readHAL(proc,processDevices,kAudioObjectPropertyScopeInput,ids,&n))return -1;
    int live=0;
    for(unsigned i=0;i<n/sizeof(*ids);i++){
        int on=running(ids[i],kAudioDevicePropertyDeviceIsRunningSomewhere);
        if(on<0)return -1;
        if(!on)continue;
        if(target && ids[i]!=target){
            // The process flag cannot identify one of several running inputs.
            if(n>sizeof(*ids))return -1;
            continue;
        }
        live=1;
    }
    return live;
}
// target=0 checks all Doubao input sources, including the built-in microphone.
static int listening(AudioDeviceID target){
    AudioObjectID clients[512];UInt32 n=sizeof clients;
    if(!readHAL(kAudioObjectSystemObject,processList,kAudioObjectPropertyScopeGlobal,clients,&n))return -1;
    int state=0;
    for(unsigned i=0;i<n/sizeof(*clients);i++){
        CFStringRef bundle=NULL;UInt32 bytes=sizeof bundle;
        if(!readHAL(clients[i],bundleID,kAudioObjectPropertyScopeGlobal,&bundle,&bytes)||!bundle)continue;
        int match=CFEqual(bundle,CFSTR("com.bytedance.inputmethod.doubaoime"));
        CFRelease(bundle);
        if(!match)continue;
        int active=capturing(clients[i],target);
        if(active>0)return 1;
        if(active<0)state=-1;
    }
    return state;
}
static int captureFailure(int code){
    puts(code==16?"capture busy":code==14?"capture timeout":code==17?"capture lost":"capture unknown");
    return code;
}
static int waitInput(AudioDeviceID id,int previous){
    uint64_t begin=clock_gettime_nsec_np(CLOCK_MONOTONIC),since=0;
    int state;
    for(;;){
        state=listening(id);
        uint64_t now=clock_gettime_nsec_np(CLOCK_MONOTONIC);
        if(now-begin>=1300000000)return captureFailure(state<0?15:previous?16:14);
        // Selecting the device can open Doubao's preview. Only a fresh
        // reader AFTER the hotkey counts. A previous reader must drop first.
        if(state==0)previous=0;
        if(previous||state!=1)since=0;
        else if(!since)since=now;
        else if(now-since>=50000000)return 0;
        usleep(15000);
    }
}
// Never enqueue microphone data if CoreAudio has changed or lost the route.
static int stillLoopback(AudioQueueRef q, CFStringRef expected){
    CFStringRef actual=NULL;
    UInt32 bytes=sizeof actual;
    if(AudioQueueGetProperty(q,kAudioQueueProperty_CurrentDevice,&actual,&bytes)||!actual)return 0;
    int same=CFEqual(expected,actual);
    CFRelease(actual);
    return same;
}
// Build 11. Decode on stdin, feed Core Audio at a fixed cadence. One producer,
// one serialized buffer callback. 20ms divides every supported Opus duration.
enum { BLOCK=960, SLOTS=24, BUFFERS=3, BLE_FRAME=3, BLE_PREROLL=8 };
typedef struct {
    float samples[SLOTS][BLOCK];
    int peaks[SLOTS];
    atomic_uint head,tail,rendered,silence,underruns,recovered,peak;
    unsigned dropped;
    unsigned preroll,initial,pending;
    CFStringRef uid;
    atomic_int done,error;
} Stream;
static Stream stream;

// Drop an entire late-arriving frame on overflow, never a partial Opus block.
static void push(Stream *s,const float *mono,unsigned n){
    unsigned tail=atomic_load(&s->tail),count=n/BLOCK;
    if(tail-atomic_load(&s->head)+count>SLOTS){s->dropped+=n;return;}
    for(unsigned k=0;k<count;k++){
        unsigned i=(tail+k)%SLOTS;
        float peak=0;
        memcpy(s->samples[i],mono+k*BLOCK,sizeof s->samples[i]);
        for(unsigned j=0;j<BLOCK;j++)peak=fmaxf(peak,fabsf(s->samples[i][j]));
        s->peaks[i]=(int)(fminf(1,peak)*100+0.5f);
    }
    atomic_store(&s->tail,tail+count);
}

// The two normal queue primers are already in flight while the ring drains.
// For 60ms BLE frames, defer the first dequeue by up to 8 x 20ms. This
// covers the measured 207ms gap from one packet to the next (60+160ms).
// Start sooner on a burst or EOF. Never add another pre-roll mid-utterance.
static void fill(Stream *s,AudioQueueRef q,AudioQueueBufferRef buf,int prime){
    if(atomic_load(&s->error))return;
    unsigned h=atomic_load(&s->head);
    int done=atomic_load(&s->done);
    unsigned queued=atomic_load(&s->tail)-h;
    if(!prime && s->preroll){
        if(done || queued>=4*BLE_FRAME)s->preroll=0;
        else {s->preroll--;prime=1;}
    }
    int data=!prime && queued;
    if(done && !data)return;
    if(!stillLoopback(q,s->uid)){atomic_store(&s->error,11);return;}
    float *out=buf->mAudioData;
    buf->mAudioDataByteSize=BLOCK*2*sizeof(float);
    if(data){
        const float *block=s->samples[h%SLOTS];
        for(unsigned i=0;i<BLOCK;i++)out[2*i]=out[2*i+1]=block[i];
    }else memset(out,0,buf->mAudioDataByteSize);
    if(AudioQueueEnqueueBuffer(q,buf,0,NULL)){atomic_store(&s->error,9);return;}
    if(data){
        unsigned v=s->peaks[h%SLOTS],old=atomic_load(&s->peak);
        while(v>old && !atomic_compare_exchange_weak(&s->peak,&old,v)){}
        // A silent run is an interior gap only if audio subsequently resumes.
        // Otherwise it is trailing padding while stdin waits for stop.
        if(s->pending){
            atomic_fetch_add(&s->silence,s->pending);
            atomic_fetch_add(&s->underruns,1);
            atomic_fetch_add(&s->recovered,1);
            s->pending=0;
        }
        atomic_fetch_add(&s->rendered,BLOCK);
        atomic_store(&s->head,h+1);
    }else if(prime)s->initial+=BLOCK;
    else s->pending+=BLOCK;
}
static void played(void *ctx,AudioQueueRef q,AudioQueueBufferRef buf){
    fill(ctx,q,buf,0);
}
static void output(Stream *s){
    printf("output %u %u %u %u %u %u\n",atomic_load(&s->rendered),atomic_load(&s->silence),
           atomic_load(&s->underruns),atomic_load(&s->recovered),s->dropped,atomic_exchange(&s->peak,0));
}
static int start(Stream *s,AudioQueueRef q){
    // start() runs immediately after pushing exactly one decoded frame.
    if(atomic_load(&s->tail)==BLE_FRAME)s->preroll=BLE_PREROLL;
    for(int i=0;i<BUFFERS;i++){
        AudioQueueBufferRef buf;
        if(AudioQueueAllocateBuffer(q,BLOCK*2*sizeof(float),&buf))return 8;
        fill(s,q,buf,i<BUFFERS-1);
        if(atomic_load(&s->error))return atomic_load(&s->error);
    }
    return AudioQueueStart(q,NULL)?10:0;
}
static int finish(Stream *s,AudioQueueRef q){
    atomic_store(&s->done,1);
    for(int i=0;i<160 && atomic_load(&s->head)!=atomic_load(&s->tail) && !atomic_load(&s->error);i++)usleep(5000);
    int err=atomic_load(&s->error);
    if(!err && atomic_load(&s->head)!=atomic_load(&s->tail))err=12;
    if(!err){
        // Stop asynchronously to drain the last enqueued buffers, then wait
        // for completion (bounded so a disappearing device cannot hang EOF).
        if(AudioQueueStop(q,false))err=13;
        UInt32 active=1,sz=sizeof active;
        for(int i=0;i<80 && active && !err;i++){
            usleep(5000);
            if(AudioQueueGetProperty(q,kAudioQueueProperty_IsRunning,&active,&sz))err=13;
        }
        if(active)err=13;
    }
    return err;
}
int main(int argc,char**argv){
    setvbuf(stdout,NULL,_IOLBF,0);
    int test=argc==2&&!strcmp(argv[1],"--meter");
    int gate=argc==2&&!strcmp(argv[1],"--wait-input");
    int any=argc==2&&!strcmp(argv[1],"--doubao-active");
    int check=argc==2&&!strcmp(argv[1],"--listening");
    AudioQueueRef q=NULL;
    AudioDeviceID id=0;
    CFStringRef uid=NULL;
    if(!test){
        if(!any)uid=device(&id);
        if(check||any){
            int state=any||uid?listening(id):-1;
            if(uid)CFRelease(uid);
            puts(state<0?"unknown":state?"active":"idle");
            return state<0?15:state?0:14;
        }
        if(!uid)return 2;
        if(argc==2&&!strcmp(argv[1],"--probe")){CFRelease(uid);return 0;}
        AudioStreamBasicDescription f={48000,kAudioFormatLinearPCM,kAudioFormatFlagsNativeFloatPacked,8,1,8,2,32,0};
        if(AudioQueueNewOutput(&f,played,&stream,NULL,NULL,0,&q)||
           AudioQueueSetProperty(q,kAudioQueueProperty_CurrentDevice,&uid,sizeof uid))return 3;
        if(!stillLoopback(q,uid))return 11;
        stream.uid=uid;
    }
    int err;OpusDecoder *dec=opus_decoder_create(48000,1,&err);if(err)return 4;
    char line[512];float mono[2880];int frames=0,peak=0;
    int previous=gate?listening(id):0;
    if(previous<0)return captureFailure(15);
    puts("ready");
    if(gate){
        if(!fgets(line,sizeof line,stdin))return 0;
        if(strcmp(line,"route\n"))return 5;
        int rc=waitInput(id,previous);if(rc)return rc;
        if(!stillLoopback(q,uid))return 11;
        puts("routed");
    }
    while(fgets(line,sizeof line,stdin)){
        unsigned char b[384];int size=0,bits=0;unsigned acc=0;
        const char *abc="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        for(int i=0;line[i]&&line[i]!='='&&line[i]!='\n';i++){
            const char *v=strchr(abc,line[i]);if(!v)return 5;
            acc=(acc<<6)|(unsigned)(v-abc);bits+=6;
            if(bits>=8){bits-=8;b[size++]=(acc>>bits)&255;}
        }
        if(!size)return 6;
        int n=opus_decode_float(dec,b,size,mono,2880,0);if(n!=960&&n!=1920&&n!=2880)return 6;
        for(int i=0;i<n;i++){int v=(int)(fabsf(mono[i])*100);if(v>peak)peak=v;}
        if(q){
            if(!stillLoopback(q,uid)){AudioQueueStop(q,true);return 11;}
            if(atomic_load(&stream.error))return atomic_load(&stream.error);
            if(gate&&!frames){
                int state=listening(id);
                if(state!=1)return captureFailure(state<0?15:17);
            }
            push(&stream,mono,n);
            if(!frames){int rc=start(&stream,q);if(rc)return rc;}
        }
        frames++;
        if(frames==1||frames%10==0){
            printf("level %d %d\n",frames,peak);peak=0;
            if(q)output(&stream);
        }
    }
    int rc=0;
    if(q){
        if(frames)rc=finish(&stream,q);
        AudioQueueDispose(q,true);
        CFRelease(uid);
        printf("padding %u %u\n",stream.initial,stream.pending);
        output(&stream);
    }
    opus_decoder_destroy(dec);return rc;
}
