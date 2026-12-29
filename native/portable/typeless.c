#include <fcntl.h>
// Local allowlist only. Key-up is sent before every reply.
#include <libevdev/libevdev.h>
#include <libevdev/libevdev-uinput.h>
#include <stdio.h>
#include <unistd.h>
static int emit(struct libevdev_uinput *u,int key,int down){
 return libevdev_uinput_write_event(u,EV_KEY,key,down) ||
        libevdev_uinput_write_event(u,EV_SYN,SYN_REPORT,0);
}
int main(void){
 struct libevdev *d=libevdev_new();
 struct libevdev_uinput *u=NULL;
 if(!d)return 1;
 libevdev_set_name(d,"NT9 Dictation Switch");
 libevdev_set_id_bustype(d,BUS_USB);
 // Advertise keyboard capabilities for udev classification.
 for(int i=KEY_ESC;i<=KEY_SPACE;i++)libevdev_enable_event_code(d,EV_KEY,i,NULL);
 const int keys[]={KEY_RIGHTALT,KEY_LEFTALT,KEY_RIGHTCTRL,KEY_LEFTCTRL,KEY_RIGHTMETA,KEY_LEFTMETA,KEY_SPACE};
 for(unsigned i=0;i<sizeof(keys)/sizeof(keys[0]);i++)libevdev_enable_event_code(d,EV_KEY,keys[i],NULL);
 int fd=open("/dev/uinput",O_WRONLY|O_NONBLOCK);
 if(fd<0||libevdev_uinput_create_from_device(d,fd,&u)<0)return 2;
 libevdev_free(d);
 usleep(750000);
 puts(libevdev_uinput_get_devnode(u));fflush(stdout);
 int c;
 while((c=getchar())!=EOF){
  int key,space=0;
  switch(c){
   case 's':case 't':key=KEY_RIGHTALT;space=c=='s';break;
   case 'b':case 'a':key=KEY_LEFTALT;space=c=='b';break;
   case 'r':case 'c':key=KEY_RIGHTCTRL;space=c=='r';break;
   case 'p':case 'l':key=KEY_LEFTCTRL;space=c=='p';break;
   case 'm':key=KEY_RIGHTMETA;break;
   case 'w':key=KEY_LEFTMETA;break;
   default:puts("error");fflush(stdout);continue;
  }
  int failed=emit(u,key,1);
  if(space&&!failed)failed|=emit(u,KEY_SPACE,1);
  usleep(85000);
  if(space)failed|=emit(u,KEY_SPACE,0);
  failed|=emit(u,key,0);
  puts(failed?"error":"ok");fflush(stdout);
 }
 libevdev_uinput_destroy(u);
}
