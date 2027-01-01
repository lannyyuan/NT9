let wifiTicket=0,currentLAN=null;
class NativeLAN {
 constructor(){
  this.token=++wifiTicket;this.readyState=0;this.bufferedAmount=0;this.pending=[];
  currentLAN=this;
  this.timer=setTimeout(()=>{if(this.readyState===0)this.close()},18000);
  this.post('lanOpen');
 }
 post(op,data=''){window.webkit.messageHandlers.nt9.postMessage(JSON.stringify([op,data,String(this.token)]))}
 send(text){if(this.readyState!==1)return;this.pending.push(text.length);this.bufferedAmount+=text.length;this.post('lanSend',text)}
 close(){
  if(this.readyState===3)return;
  clearTimeout(this.timer);this.readyState=3;
  if(currentLAN===this)currentLAN=null;
  this.post('lanClose'); this.onclose?.();
 }
}
window.nt9LAN=(token,op,data)=>{
 const link=currentLAN;if(!link||token!==link.token)return;
 if(op==='closed'){link.close();return}
 if(op==='sent'){link.bufferedAmount-=link.pending.shift()||0;return}
 clearTimeout(link.timer);link.readyState=1;
 if(op==='message')link.onmessage?.({data});
};
