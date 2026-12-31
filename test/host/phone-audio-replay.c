#include <assert.h>
#include <AudioToolbox/AudioToolbox.h>
#include <CoreFoundation/CoreFoundation.h>
static int wrong,fail;
static OSStatus mockget(AudioQueueRef q, AudioQueuePropertyID prop, void *data, UInt32 *sz){
    assert(prop==kAudioQueueProperty_CurrentDevice);
    CFStringRef u=wrong?CFSTR("not-loopback"):CFSTR("bh");
    CFRetain(u);*(CFStringRef*)data=u;return 0;
}
static OSStatus mockput(AudioQueueRef q,AudioQueueBufferRef b,UInt32 n,const AudioStreamPacketDescription *d){
    assert(b->mAudioDataByteSize==960*2*sizeof(float));return fail;
}
#define AudioQueueGetProperty mockget
#define AudioQueueEnqueueBuffer mockput
#define main nt9_main
#include "../../native/nt9-mic.c"
#undef main
int main(void){
 float mono[3*BLOCK],stereo[2*BLOCK];for(int i=0;i<3*BLOCK;i++)mono[i]=0.125;
 AudioQueueBuffer b={.mAudioData=stereo,.mAudioDataBytesCapacity=sizeof stereo};
 Stream s={.uid=CFSTR("bh")};
 int gaps[41]={140,240,210,270,240,360,240,330,390,420,240,270,210,330,240,390,210,330,180,420,300,480,210,240,270,300,210,210,270,180,180,270,180,360,210,330,210,270,241,179,180};
 int next=0,t=0;unsigned rendered=0;
 for(int i=0;i<42;i++){
   push(&s,mono,2880);push(&s,mono,2880);
   if(i==0){fill(&s,NULL,&b,1);fill(&s,NULL,&b,1);assert(s.head==0 && s.silence==0);}
   next+=i<41?gaps[i]:120;
   while(t<next){played(&s,NULL,&b);t+=20;for(int j=0;j<2*BLOCK;j++)assert(stereo[j]==stereo[0]);if(stereo[0]!=0){assert(stereo[0]==0.125f);rendered+=BLOCK;}}
 }
 assert(rendered==84*2880 && s.rendered==rendered && !s.dropped && s.underruns==41 && s.recovered==41 && s.peak==13);output(&s);
 for(int i=0;i<9;i++)push(&s,mono,2880);
 assert(s.dropped==2880 && s.tail-s.head==24);
 wrong=1;played(&s,NULL,&b);assert(s.error==11 && s.rendered==rendered);s.error=0;wrong=0;
 fail=1;played(&s,NULL,&b);assert(s.error==9 && s.rendered==rendered);s.error=0;fail=0;
 s.done=1;for(int i=0;i<28;i++)played(&s,NULL,&b);
 assert(s.rendered==rendered+24*BLOCK && s.tail==s.head && s.underruns==41);
 puts("PASS 84 frames, 41 recoveries, zero stale data, overflow, UID changed, enqueue error, EOF");
}
