package app.nt9.remote;

public final class DedicatedTest {
    public static void main(String[] args) {
        Dedicated input = new Dedicated();
        assert Dedicated.IDLE_MS == 60000;
        assert input.touch(true,false,true);
        assert !input.idle();
        assert input.touch(false,false,false);
        assert input.touch(false,true,false);
        assert input.idle();
        assert !input.touch(true,false,false);
        assert !input.touch(false,true,false);
        assert input.key(5,true,false,true);
        assert input.key(5,true,true,false);
        assert input.key(5,false,false,false);
        assert !input.key(5,true,false,false);
        assert !input.idle();
        input.cancel();
        assert input.idle();
        assert input.key(5,false,false,false);
        assert !input.key(5,true,false,false);
        assert !input.key(5,false,false,false);
        for (String op : new String[]{"notify","write","close","audio"}) {
            assert !Dedicated.accepts(op,2,3);
            assert Dedicated.accepts(op,3,3);
        }
        for (String op : new String[]{"host","dedicated","ready","connect"})
            assert Dedicated.accepts(op,4,3);
        for(int first=0;first<=5;first++) {
            for(int next=0;next<=5;next++){
                Dedicated.Hosts h=new Dedicated.Hosts(-1,first);
                assert h.fallback()==-1;
                h.selected=first;
                assert h.ready(first);
                h.selected=next;
                if(first!=next){
                    assert !h.ready(first);
                    assert h.fallback()==first;
                    assert h.startup()==Dedicated.Hosts.preferred(first);
                }
                assert h.ready(next);
                assert h.fallback()==-1;
                assert h.startup()==Dedicated.Hosts.preferred(next);
                assert new Dedicated.Hosts(h.startup(),first).selected==h.startup();
            }
        }
        System.out.println("Dedicated input and stale radio ticket tests passed");
    }
}
