// Deterministic callback cadence with real ring, primer, route and drain code.
// 207ms is the measured maximum inter-packet gap. Other arrivals are synthetic.
#include <assert.h>
#include <AudioToolbox/AudioToolbox.h>
#include <CoreFoundation/CoreFoundation.h>
static float stereo[1920];
static AudioQueueBuffer buffer={.mAudioData=stereo,.mAudioDataBytesCapacity=sizeof stereo};
static unsigned blocks,heard;
static int deviceProperty(AudioQueuePropertyID k,void *out){
    if(k==kAudioQueueProperty_CurrentDevice)*(CFStringRef*)out=CFRetain(CFSTR("bh"));
    else {assert(k==kAudioQueueProperty_IsRunning);*(UInt32*)out=0;}
    return 0;
}
static int enqueue(AudioQueueBufferRef b){
    assert(b->mAudioDataByteSize==sizeof stereo);
    for(int i=1;i<1920;i++)assert(stereo[i]==stereo[0]);
    if(stereo[0]!=0){
        // Unique markers catch truncation, swaps and accidental replay.
        heard++;
        assert(stereo[0]==heard/1024.f);
    }
    blocks++;
    return 0;
}
#define AudioQueueAllocateBuffer(q,n,b) (*(b)=&buffer,0)
#define AudioQueueGetProperty(q,k,v,n) deviceProperty(k,v)
#define AudioQueueEnqueueBuffer(q,b,n,p) enqueue(b)
#define AudioQueueStart(q,t) 0
#define AudioQueueStop(q,t) 0
#define main helper
#include "../../native/nt9-mic.c"
#undef main
static unsigned sent;
static void packet(Stream *s,unsigned count){
    float mono[3*BLOCK];
    for(unsigned i=0;i<count;i++){
        sent++;
        for(int j=0;j<BLOCK;j++)mono[i*BLOCK+j]=sent/1024.f;
    }
    push(s,mono,count*BLOCK);
}
static void begin(Stream *s,unsigned count){
    memset(s,0,sizeof *s);
    blocks=heard=sent=0;
    s->uid=CFSTR("bh");
    packet(s,count);
    assert(start(s,NULL)==0);
    assert(blocks==3);
}
static void drain(Stream *s){
    s->done=1;
    for(unsigned k=0;k<SLOTS+2;k++)played(s,NULL,&buffer);
    assert(s->head==s->tail && !s->error && !s->dropped);
    assert(heard==sent && s->rendered==BLOCK*sent);
    assert(blocks*BLOCK==s->rendered+s->initial+s->silence+s->pending);
}
int main(void){
    Stream s;
    // Move one delayed packet through every possible position in 54 frames.
    for(int late=1;late<54;late++){
        begin(&s,3);
        int next=1;
        for(int t=20;next<54;t+=20){
            if(t>=next*60+(next>=late?147:0)){packet(&s,3);next++;}
            played(&s,NULL,&buffer);
        }
        drain(&s);
        assert(heard==162 && s.initial<=10*BLOCK && !s.silence && !s.underruns);
    }
    // Packet gap beyond the budget, followed by late EOF. Count only the
    // 200ms interior gap; the final 160ms is separate stop padding.
    begin(&s,3);
    for(int t=20;t<=620;t+=20){
        if(t==420)packet(&s,3);
        played(&s,NULL,&buffer);
    }
    drain(&s);
    assert(s.initial==10*BLOCK && s.pending==8*BLOCK);
    assert(s.silence==10*BLOCK && s.underruns==1 && s.recovered==1);
    // A short press still delivers its first frame without waiting 160ms.
    begin(&s,3);drain(&s);
    assert(s.initial==3*BLOCK && !s.silence && !s.pending);
    begin(&s,3);
    for(int n=0;n<3;n++)packet(&s,3);
    played(&s,NULL,&buffer);
    assert(heard==1 && s.initial==3*BLOCK);
    drain(&s);
    for(int n=1;n<=2;n++){
        begin(&s,n);assert(heard==1 && s.initial==2*BLOCK);drain(&s);
    }
    puts("PASS 53 positions of 207ms gap, extended gap, EOF, burst, 20/40ms frames");
}
