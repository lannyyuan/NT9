/* Observe only the isolated Xvfb display created by test-x11.sh. */
#include <X11/Xlib.h>
#include <X11/keysym.h>
#include <stdio.h>
#include <unistd.h>
int main(void) {
 Display *d=XOpenDisplay(NULL);
 if (!d) return 2;
 Window root=DefaultRootWindow(d);
 XSelectInput(d,root,KeyPressMask|KeyReleaseMask|ButtonPressMask|ButtonReleaseMask|PointerMotionMask);
 XSync(d,False);
 puts("ready"); fflush(stdout);
 alarm(12);
 int expect[]={KeyPress,KeyRelease,MotionNotify,ButtonPress,ButtonRelease,ButtonPress,ButtonRelease};
 for(int i=0;i<7;i++){
   XEvent e;
   XNextEvent(d,&e);
   printf("event %d at %d,%d\n",e.type,e.xkey.x_root,e.xkey.y_root);
   if(e.type!=expect[i])return 3;
   if(i<2 && XLookupKeysym(&e.xkey,0)!=XK_a)return 4;
   if(i==2 && (e.xmotion.x_root!=416 || e.xmotion.y_root!=293))return 5;
   if(i>2 && e.xbutton.button!=1)return 6;
 }
 XCloseDisplay(d);
 return 0;
}
