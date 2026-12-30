// Temporary gameplay tuning, not measured abilities or psychological data.
// A roster can override these with goalieSkills: {reaction, mobility, composure}.
const EXPERIMENTAL=Object.freeze({
  'can-8476412':{reaction:.52,mobility:.49,composure:.54},
  'can-8475311':{reaction:.49,mobility:.47,composure:.55},
  'can-8480313':{reaction:.51,mobility:.53,composure:.48},
  'rus-bobrovsky':{reaction:.54,mobility:.52,composure:.49},
  'rus-vasilevskiy':{reaction:.53,mobility:.50,composure:.56},
  'rus-8478048':{reaction:.55,mobility:.51,composure:.51},
});
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const skill=(v)=>Number.isFinite(v)?clamp(v,0,1):.5;
export function goalieSkills(player){
  const data={...(EXPERIMENTAL[player.id]||{}),...(player.goalieSkills||{})};
  return {reaction:skill(data.reaction),mobility:skill(data.mobility),composure:skill(data.composure)};
}
export function newGoalieForm(){return {confidence:0,saves:0,goals:0,lastSaveShotId:null};}
export function goalieModifiers(player){
  const skills=goalieSkills(player),confidence=clamp(Number(player.goalieForm?.confidence)||0,-1,1);
  return {reactionSeconds:(.5-skills.reaction)*.02-confidence*.012,
    movementScale:clamp(1+(skills.mobility-.5)*.08+confidence*.035,.94,1.06)};
}
export function decayGoalieForm(player,dt){
  const form=player.goalieForm;if(!form||!Number.isFinite(dt)||dt<=0)return;
  form.confidence=clamp(form.confidence*Math.exp(-Math.min(dt,1)/180),-1,1);
}
export function recordGoalieSave(player,shot){
  const form=player.goalieForm;
  if(!form||!shot||shot.id==null||shot.team===player.team||form.lastSaveShotId===shot.id)return false;
  // Distance is a rough cue for difficult chances, not a real xG estimate.
  const danger=clamp((14-(shot.distance||14))/11,0,1);
  form.confidence=clamp(form.confidence+.025+.055*danger,-1,1);
  form.saves++;form.lastSaveShotId=shot.id;return true;
}
export function recordGoalieGoal(player,shot){
  const form=player.goalieForm;if(!form)return;
  const danger=shot?clamp((14-(shot.distance||14))/11,0,1):.5;
  const composure=goalieSkills(player).composure;
  // A close-range goal is less indicative of a mistake than an easy long shot.
  form.confidence=clamp(form.confidence-(.10-.06*danger)*(1.15-.3*composure),-1,1);
  form.goals++;
}
