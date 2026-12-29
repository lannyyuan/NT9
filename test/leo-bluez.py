"""Run with dbus-run-session -- python3 test/leo-bluez.py from the project root."""
import os, subprocess, sys, select
import dbus, dbus.service as service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

if len(sys.argv)>1:
    DBusGMainLoop(set_as_default=True)
    bus=dbus.SessionBus()
    name=service.BusName('org.bluez',bus,do_not_queue=True)
    class Mock(service.Object):
        @service.method('org.freedesktop.DBus.ObjectManager',out_signature='a{oa{sa{sv}}}')
        def GetManagedObjects(self):return {}
        @service.method('org.bluez.GattManager1',in_signature='oa{sv}')
        def RegisterApplication(self,path,opts):pass
        @service.method('org.bluez.LEAdvertisingManager1',in_signature='oa{sv}')
        def RegisterAdvertisement(self,path,opts):pass
    root=Mock(bus,'/')
    adapter=Mock(bus,'/org/bluez/hci0')
    agent=Mock(bus,'/org/bluez')
    print('ready',flush=True)
    GLib.MainLoop().run()
else:
    env=dict(os.environ,DBUS_SYSTEM_BUS_ADDRESS=os.environ['DBUS_SESSION_BUS_ADDRESS'])
    def expect(proc,line):
        assert select.select([proc.stdout],[],[],8)[0],line
        result=proc.stdout.readline().strip()
        assert result==line,(result,line)
    for i in range(2):
        mock=subprocess.Popen([sys.executable,__file__,'mock'],stdout=subprocess.PIPE,text=True)
        try:
            expect(mock,'ready')
            bridge=subprocess.Popen(['bin/leo-ble'],env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
            try:
                expect(bridge,'state advertising')
                mock.terminate()
                expect(bridge,'state bluez-replaced')
                assert bridge.wait(timeout=5)==0
                print('PASS isolated BlueZ loss',i+1)
            finally:
                if bridge.poll() is None:bridge.kill()
                bridge.wait()
        finally:
            mock.terminate()
            mock.wait()
