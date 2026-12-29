#include <fcntl.h>
// Fixed-function Right Alt switch for Typeless. EOF always releases the key.
#include <libevdev/libevdev.h>
#include <libevdev/libevdev-uinput.h>
#include <stdio.h>
#include <unistd.h>
static int emit(struct libevdev_uinput *u,int down){
 return libevdev_uinput_write_event(u,EV_KEY,KEY_RIGHTALT,down) ||
        libevdev_uinput_write_event(u,EV_SYN,SYN_REPORT,0);
}
int main(void){
 struct libevdev *d=libevdev_new();
 struct libevdev_uinput *u=NULL;
 if(!d)return 1;
 libevdev_set_name(d,"NT9 Dictation Switch");
 libevdev_set_id_bustype(d,BUS_USB);
 // Advertise keyboard capabilities for udev classification. Only Right Alt is emitted.
 for(int i=KEY_ESC;i<=KEY_SPACE;i++)libevdev_enable_event_code(d,EV_KEY,i,NULL);
 libevdev_enable_event_code(d,EV_KEY,KEY_RIGHTALT,NULL);
 int fd=open("/dev/uinput",O_WRONLY|O_NONBLOCK);
 if(fd<0||libevdev_uinput_create_from_device(d,fd,&u)<0)return 2;
 libevdev_free(d);
 usleep(750000);
 puts(libevdev_uinput_get_devnode(u));fflush(stdout);
 int c;
 while((c=getchar())!=EOF){
  if(c!='t')continue;
  int failed=emit(u,1);
  usleep(85000);
  puts((emit(u,0)||failed)?"error":"ok");fflush(stdout);
 }
 emit(u,0);libevdev_uinput_destroy(u);
}
