package app.nt9.remote;
public final class MicGuardTest {
    public static void main(String[] args) {
        if(!MicGuardTest.class.desiredAssertionStatus())throw new IllegalStateException("Enable assertions with -ea");
        for(int n:new int[]{1,2}) {
            assert Dedicated.validAudio(1,"mic","data",null,"test",1,n);
            assert Dedicated.validAudio(1,"mic",null,13,"test",2,n);
            for(String op:new String[]{"start","probe","host","stop","close","notify","audio"})
                assert !Dedicated.validAudio(1,"mic",op,13,"test",2,n);
        }
        assert !Dedicated.validAudio(1,"mic",null,null,"c",3,1);
        assert !Dedicated.validAudio(1,"mic",null,0,"c",3,1);
        assert !Dedicated.validAudio(1,"mic",null,"3","c",3,1);
        assert !Dedicated.validAudio(1,"mic",null,2,"c",0,1);
        assert !Dedicated.validAudio(1,"mic",null,2,"",3,1);
        assert !Dedicated.validAudio(1,"mic",null,2,"c",3,3);
        assert !Dedicated.validAudio(1,"mic",null,2,"c",3,0);
        assert !Dedicated.validAudio(1,"pair",null,2,"c",3,1);
        assert !Dedicated.validAudio(2,"mic",null,2,"c",3,1);
        System.out.println("Android tagged/legacy mic frames accepted, controls and invalid frames rejected");
    }
}
