// The menu owns replay requests. Generated codes stay out of the input so
// rematch, live TV and a fresh start all draw once per game.
const MAX_SEED=0xffffffff;

export function createCpuSeedSource(random=Math.random){
  let previous=0;
  return value=>{
    const requested=Number(value);
    if(Number.isInteger(requested)&&requested>=1&&requested<=MAX_SEED){
      previous=requested;
      return requested;
    }
    // Sample all nonzero uint32 values except the last code, without retrying.
    let seed=1+Math.floor(random()*(previous?MAX_SEED-1:MAX_SEED));
    if(previous&&seed>=previous)seed++;
    previous=seed;
    return seed;
  };
}
