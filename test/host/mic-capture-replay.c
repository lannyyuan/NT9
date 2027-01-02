// Build on macOS with the same include/library flags as native/nt9-mic.c.
// Real helper and Opus decoder, simulated clock, HAL, stdin and output queue.
// Only relative offsets are used. No audio hardware, hotkeys or recordings.
#include <CoreAudio/CoreAudio.h>
#include <AudioToolbox/AudioToolbox.h>
#include <CoreFoundation/CoreFoundation.h>
#include <opus/opus.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdatomic.h>
#include <time.h>
#include <unistd.h>

#define CHECK(x) do { if(!(x)){fprintf(stderr,"line %d: %s\n",__LINE__,#x);exit(1);} }while(0)
enum { BH=11, BUILTIN=12, IME=13 };
static struct {
    int ms,on,off,modern,otherApp,output,wrongInput,unknown,otherWriter,firstFrame;
    int lines,ready,routed,started,preview;
} sim;

static int property(AudioObjectID id,const AudioObjectPropertyAddress *a,UInt32 *bytes,void *value){
    int active=(sim.ms>=sim.on && sim.ms<sim.off)||(sim.preview && sim.ms<90);
    UInt32 number=0;
    CFStringRef text=NULL;
    switch(a->mSelector){
        case kAudioHardwarePropertyDevices:number=BH;break;
        case kAudioObjectPropertyName:text=CFSTR("BlackHole 2ch");break;
        case kAudioDevicePropertyDeviceUID:text=CFSTR("test-uid");break;
        case 'prs#':if(sim.unknown)return -1;number=IME;break;
        case 'pbid':text=sim.otherApp?CFSTR("test-writer"):CFSTR("com.bytedance.inputmethod.doubaoime");break;
        case 'piri':CHECK(sim.modern);number=active;break;
        case 'pir?':CHECK(!sim.modern);number=0;break;
        case 'pdv#':
            if(a->mScope==kAudioObjectPropertyScopeOutput){
                if(!sim.output){*bytes=0;return 0;}
                number=BUILTIN;
            }else{
                CHECK(a->mScope==kAudioObjectPropertyScopeInput);
                if(!active || sim.output==1){*bytes=0;return 0;}
                number=sim.wrongInput?BUILTIN:BH;
            }
            break;
        case kAudioDevicePropertyDeviceIsRunningSomewhere:
            number=active||(id==BH && sim.otherWriter);break;
        default:CHECK(0);
    }
    if(text){CHECK(*bytes>=sizeof text);*(CFStringRef*)value=CFRetain(text);*bytes=sizeof text;}
    else {CHECK(*bytes>=sizeof number);memcpy(value,&number,sizeof number);*bytes=sizeof number;}
    return 0;
}
static int queueProperty(AudioQueuePropertyID key,void *value){
    if(key==kAudioQueueProperty_CurrentDevice)*(CFStringRef*)value=CFRetain(CFSTR("test-uid"));
    else {CHECK(key==kAudioQueueProperty_IsRunning);*(UInt32*)value=0;}
    return 0;
}
static int allocate(AudioQueueBufferRef *buf){
    static float storage[1920];
    static AudioQueueBuffer buffer={.mAudioDataBytesCapacity=sizeof storage,.mAudioData=storage};
    *buf=&buffer;return 0;
}
static char *nextLine(char *line,size_t capacity){
    if(sim.lines++==0){
        CHECK(sim.ready==1);sim.ms=0;
        snprintf(line,capacity,"route\n");
    }else if(sim.lines==2){
        CHECK(sim.routed>0);
        if(sim.firstFrame>sim.ms)sim.ms=sim.firstFrame;
        snprintf(line,capacity,"+P/+\n"); // 20 ms Opus silence
    }else return NULL;
    return line;
}
static int event(const char *s){
    if(!strcmp(s,"ready"))sim.ready++;
    if(!strcmp(s,"routed"))sim.routed=sim.ms;
    return 0;
}

#define AudioObjectGetPropertyData(id,a,n,p,b,v) property(id,a,b,v)
#define AudioObjectHasProperty(id,a) ((void)(a),sim.modern)
#define clock_gettime_nsec_np(clock) ((10000ULL+sim.ms)*1000000ULL)
#define usleep(us) ((void)(sim.ms+=(us)/1000))
#define AudioQueueNewOutput(f,cb,s,l,m,k,q) ((void)(f),(void)(cb),*(q)=(AudioQueueRef)&sim,0)
#define AudioQueueGetProperty(q,k,v,n) ((void)(q),(void)(n),queueProperty(k,v))
#define AudioQueueSetProperty(q,k,v,n) 0
#define AudioQueueAllocateBuffer(q,n,b) allocate(b)
#define AudioQueueEnqueueBuffer(q,b,n,p) 0
#define AudioQueueStart(q,t) (++sim.started,0)
#define AudioQueueStop(q,t) ((void)(q),queueStop())
#define AudioQueueDispose(q,t) ((void)(q))
#define setvbuf(stream,buf,mode,n) ((void)0)
#define puts(s) event(s)
#define fgets(line,n,in) nextLine(line,n)
#define main helper
static int queueStop(void){return 0;}
#include "../../native/nt9-mic.c"
#undef main
#undef puts

static void scenario(int on,int off){
    memset(&sim,0,sizeof sim);
    sim.on=on;sim.off=off;
    memset(&stream,0,sizeof stream);
}
static void run(int code,int routed,int started){
    char *args[]={"nt9-mic","--wait-input",NULL};
    CHECK(helper(2,args)==code);
    CHECK(!!sim.routed==routed);
    CHECK(sim.started==started);
}
int main(void){
    // Relative to the start of the original writer on the Intel host.
    // Failed session: the previous reader had stopped 18 ms earlier.
    scenario(-4743,-18);sim.otherWriter=1;run(14,0,0);
    // Same stale reader if the pre-key check happens while still active.
    scenario(-4743,-18);sim.ms=-30;run(14,0,0);
    scenario(-4743,4476);run(16,0,0);
    scenario(202,1800);sim.preview=1;sim.output=2;run(0,1,1);CHECK(sim.routed>=252);
    // Successful session: the reader starts 63 ms late.
    scenario(63,4476);run(0,1,1);CHECK(sim.routed>=113 && sim.routed<=150);
    scenario(63,95);run(14,0,0);
    scenario(63,180);sim.firstFrame=224;run(17,1,0);
    scenario(63,4476);sim.otherApp=1;run(14,0,0);
    scenario(63,4476);sim.wrongInput=1;run(14,0,0);
    scenario(63,4476);sim.unknown=1;run(15,0,0);
    scenario(63,4476);sim.output=1;run(14,0,0);
    scenario(63,4476);sim.output=2;sim.modern=1;run(0,1,1);
    puts("PASS: 12 HAL replay cases, including -18 ms, +63 ms and duplex reopen.");
    return 0;
}
