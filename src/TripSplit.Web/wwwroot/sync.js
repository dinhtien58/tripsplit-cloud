"use strict";
const TripSync={
  source:null,tripId:null,last:0,pending:false,timer:null,lastInteraction:0,
  close(){this.source?.close();this.source=null;this.tripId=null;this.last=0;this.pending=false;clearTimeout(this.timer);},
  connect(id){
    if(this.tripId===id)return;this.close();this.tripId=id;
    if(!window.EventSource)return;
    this.source=new EventSource(`/api/trips/${id}/events`);
    this.source.addEventListener('ready',event=>{
      this.last=Math.max(this.last,Number(event.lastEventId)||0);
      // Reconcile the snapshot/subscribe gap, including reconnects after an offline period.
      this.pending=true;clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),250);
    });
    this.source.addEventListener('trip-update',event=>{
      const sequence=Number(event.lastEventId);if(this.tripId!==id || sequence<=this.last)return;
      this.last=sequence;this.pending=true;clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),250);
    });
  },
  async flush(){
    if(!this.pending||S.trip?.id!==this.tripId||!navigator.onLine||modal.open||Date.now()-this.lastInteraction<2000||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||S.tab==='import'||S.tab==='assistant'||S.tab==='map')return;
    this.pending=false;const id=this.tripId;
    try{const t=await api('/trips/'+id);if(this.tripId!==id || S.trip?.id!==id)return;const stamp=JSON.stringify(t);
      if(modal.open || Date.now()-this.lastInteraction<2000){this.pending=true;return;}
      if(stamp!==S.stamp){S.trip=t;S.stamp=stamp;shell();}else if(['checklist','wallet','recap'].includes(S.tab))await TravelUI.render(S.tab);
    }catch{this.pending=true;}
  },
  fallback(){return !this.source || this.source.readyState!==EventSource.OPEN;}
};
document.addEventListener('focusout',()=>setTimeout(()=>TripSync.flush(),300));
for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>{TripSync.lastInteraction=Date.now();},{passive:true});
window.addEventListener('online',()=>TripSync.flush());
setInterval(()=>TripSync.flush(),3000);
