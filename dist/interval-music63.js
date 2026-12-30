// Match intermissions only. Decode locally once, after a real user gesture
// has enabled the arena audio context. An old load cannot start after a skip.
const songs=['Rush-Hour','Neon-Ice','Redline','Night-Shift'];
export class IntervalMusic {
  constructor(load=async (name,ctx)=>{
    const response=await fetch(new URL('./'+name+'.mp3',import.meta.url));
    if(!response.ok)throw Error(String(response.status));
    return ctx.decodeAudioData(await response.arrayBuffer());
  }){
    this.load=load;this.cache=new Map();this.generation=0;this.next=0;
  }
  sync(audio,state){
    const c=audio.ctx;
    if(!c||state?.phase!=='intermission'||state.paused||audio.muted||globalThis.document?.hidden){
      this.stop();return;
    }
    if(this.match!==state){
      this.match=state;
      this.first=this.next;
      this.next=(this.next+2)%songs.length;
    }
    const index=(this.first+Math.max(0,(state.period||1)-1))%songs.length;
    if(this.state===state&&this.period===state.period)return;
    this.stop();
    this.state=state;this.period=state.period;
    this.play(audio,index,this.generation);
  }
  async play(audio,index,token){
    const {ctx:c,master}=audio;
    const name=songs[index];
    if(!this.cache.has(name))this.cache.set(name,this.load(name,c));
    let buffer;
    try{buffer=await this.cache.get(name);}
    catch{this.cache.delete(name);if(token===this.generation)console.warn('Музыка перерыва недоступна',name);return;}
    if(token!==this.generation||audio.muted||this.state?.phase!=='intermission'||globalThis.document?.hidden)return;
    const src=c.createBufferSource(),gain=c.createGain(),now=c.currentTime;
    src.buffer=buffer;
    gain.gain.setValueAtTime(0,now);
    const level=name==='Neon-Ice' ? .5 : .8;
    gain.gain.linearRampToValueAtTime(level,now+.35);
    gain.gain.setValueAtTime(level,now+buffer.duration-.65);
    gain.gain.linearRampToValueAtTime(0,now+buffer.duration);
    src.connect(gain);gain.connect(master);
    this.voice={src,gain,c,name};
    src.onended=()=>{
      src.disconnect();gain.disconnect();
      if(token===this.generation&&this.voice?.src===src)this.play(audio,(index+1)%songs.length,token);
    };
    src.start();
  }
  stop(){
    if(!this.state&&!this.voice)return;
    this.generation++;this.state=null;
    if(this.voice){
      const {src,gain,c}=this.voice,now=c.currentTime;
      const level=gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(level,now);
      gain.gain.linearRampToValueAtTime(0,now+.32);
      src.stop(now+.34);this.voice=null;
    }
  }
}
