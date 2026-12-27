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
#include <unistd.h>
static CFStringRef device(void){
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
        if(!AudioObjectGetPropertyData(ids[i],&a,0,NULL,&n,&uid))return uid;
    }
    return NULL;
}
static atomic_int queued;
static void played(void *ctx,AudioQueueRef q,AudioQueueBufferRef buf){
    AudioQueueFreeBuffer(q,buf);atomic_fetch_sub(&queued,1);
}
int main(int argc,char**argv){
    setvbuf(stdout,NULL,_IOLBF,0);
    int test=argc==2&&!strcmp(argv[1],"--meter");
    AudioQueueRef q=NULL;
    if(!test){
        CFStringRef uid=device();if(!uid)return 2;
        if(argc==2&&!strcmp(argv[1],"--probe")){CFRelease(uid);return 0;}
        AudioStreamBasicDescription f={48000,kAudioFormatLinearPCM,kAudioFormatFlagsNativeFloatPacked,8,1,8,2,32,0};
        if(AudioQueueNewOutput(&f,played,NULL,NULL,NULL,0,&q)||
           AudioQueueSetProperty(q,kAudioQueueProperty_CurrentDevice,&uid,sizeof uid))return 3;
        CFRelease(uid);
    }
    int err;OpusDecoder *dec=opus_decoder_create(48000,1,&err);if(err)return 4;
    char line[512];float mono[2880];int frames=0,peak=0;
    puts("ready");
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
            if(atomic_load(&queued)>12)return 7;
            AudioQueueBufferRef buf;
            if(AudioQueueAllocateBuffer(q,n*8,&buf))return 8;
            float *out=buf->mAudioData;buf->mAudioDataByteSize=n*8;
            for(int i=0;i<n;i++)out[2*i]=out[2*i+1]=mono[i];
            atomic_fetch_add(&queued,1);
            if(AudioQueueEnqueueBuffer(q,buf,0,NULL))return 9;
            if(!frames&&AudioQueueStart(q,NULL))return 10;
        }
        frames++;
        if(frames==1||frames%10==0){printf("level %d %d\n",frames,peak);peak=0;}
    }
    if(q){AudioQueueFlush(q);for(int i=0;i<40&&atomic_load(&queued);i++)usleep(10000);AudioQueueDispose(q,true);}
    opus_decoder_destroy(dec);return 0;
}
