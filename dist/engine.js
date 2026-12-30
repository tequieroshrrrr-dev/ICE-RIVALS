import {advanceLap} from './opening-lap.js';
import {BENCH_LAYOUT} from './goal-celebration-layout.js';
import {HOLD_SECONDS,COVER_MIN,WHISTLE_PAUSE,outletScore} from './goalie-hold.js';
import {cue} from './rink-cues.js';
import {restart33} from './stride33.js';
import {startLow71,lowCandidate71,commitLow71,endLow71,deflect72,remainder72,release72} from './low-play71.js';
import {ready71,warmRig71} from './low-rig71.js';
import {handEntry70} from './hand-flight70.js';
import {contact69} from './keeper69.js';
import {stepKeeper68,outlet68} from './keeper68.js';
import {tick40,choose40,twist40,blade40} from './ir-motion.js';
import {settle47} from './live47.js';
import {sprintBoost57} from './free-sprint57.js';
import {receive57,passHit59,lead59} from './receive57.js';
import {profiles} from './assets/ir40/profiles.js';
import {stickContactWorld} from './stick-contact.js';
import {drawClock56,drawPocket56} from './faceoff-contact56.js';
import {getGrip} from './handedness.js';
import {flankGuard} from './goalie-angle.js';
import {GOALIE_POST_PLAY,predictGoaliePuck,goaliePuckAtDepth} from './goalie-post-play.js';
// ICE RIVAL. Simulation uses metres and seconds; rendering is entirely separate.
import { RINK } from './rink.js';
import {collidePuckGoalNet,collidePlayerGoal} from './goal-collision.js';
import { ACTION_TIMING, SHOT_HOLD_THRESHOLD, SHOT_FULL_CHARGE } from './action-timing.js';
import {startShootout,resetShootoutAttempt,completeShootoutAttempt,updateShootoutAttempt,advanceShootoutResult} from './shootout-mode.js';
import {TARGETS,targetAt,recordPuckPoint} from './target-practice.js';
import {chooseShootoutShot} from './shootout-shot-choice.js';
import {newGoalieForm,goalieModifiers,decayGoalieForm,recordGoalieSave,recordGoalieGoal} from './goalie-form.js';
import {goalieReadError} from './goalie-shot-read.js';
import {gradeShotTiming,shotTimingWindow} from './shot-timing.js';
import {chooseShotHeight,SHOT_FLIGHT_TUNING} from './shot-height.js';
import {hotZoneState} from './player-hot-zones.js';
import {findOddManPass,findPositionalPass,openShotSide,hasOddManRush} from './odd-man-rush.js';
import {goalieSight,screenDecisionProbability,shotBlockOpportunity,playerSkill,gazeAccuracyScale,resolvePlayerSkills} from './skater-tactics.js';
import {SituationalSkillRuntime,resolveSituationalSkills,observeSkillSkating,SKILL_DEFINITIONS,SHOT_PERK_LIMITS} from './situational-skills.js';
import {selectTipAttempt,findAttackingDeflection,applyAttackingDeflection} from './shot-deflection.js';
import {goalieCollisionRegion} from './goalie-collision-region.js';
import {GOALIE_LATERAL_REACH,goalieCollisionRadius,updateGoalieLateralReach} from './goalie-lateral-reach.js';
import {PENALTY_BOX} from './penalty-box-layout.js';
import {GoalieShotStats} from './goalie-shot-stats.js';
import {gameplayShotMotion} from './shot-variants.js';
import {SkatingStateController} from './skating-state.js';
import {hasClearBreakaway} from './breakaway-attack.js';
import {isAIPassTargetOnside} from './ai-pass-legality.js';
import {cornerAssignments,slotReceiver} from './ai-zone.js';
import {FiveManTactics,steerTraffic} from './team-tactics.js';
import {planReboundPocket,advanceReboundPocket} from './rebound-pocket67.js';
import {readTriangle,openTrailer} from './rush-support67.js';
import {CreaseRoutes} from './crease-route66.js';
import {resolveCreaseContact} from './crease-contact66.js';
import {offsideAtEntry,entryRunner} from './line-rules63.js';
import {beginGoalCelebration,updateGoalCelebration,skipGoalCelebration,clearGoalCelebration} from './goal-celebration.js';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hypot = Math.hypot;
const other = team => team === 'RUS' ? 'CAN' : 'RUS';
const normalize = (x, z) => { const length = hypot(x, z); return length > 0.0001 ? [x / length, z / length] : [0, 0]; };
const GOAL_X = RINK.goalLineX;
const GOAL_WIDTH = RINK.goalHalfWidth;
const GOAL_HEIGHT = RINK.goalHeight;
const SKATE_ACCELERATION = 10.8;
const PUCK_R=RINK.puckRadius, PUCK_H=RINK.puckHalfHeight, POST_R=RINK.goalPostRadius, POST_Z=GOAL_WIDTH+POST_R, BAR_Y=GOAL_HEIGHT+POST_R;
const DIFFICULTIES = {
  easy: {speed: 0.88, reaction: 0.38, accuracy: 0.40, save: 0.66},
  normal: {speed: 1, reaction: 0.24, accuracy: 0.24, save: 0.79},
  hard: {speed: 1.07, reaction: 0.13, accuracy: 0.12, save: 0.89},
};

export class HockeyEngine {
  constructor(options = {}) {
    this.options = {...options};
    this.reset(options);
  }

  reset(options = {}) {
    this.options = {...this.options, ...options};
    const {rosters, playerTeam = 'RUS', difficulty = 'normal', periodSeconds = 120, seed = 51017} = this.options;
    if (!rosters?.RUS?.players || !rosters?.CAN?.players) throw new Error('HockeyEngine requires Russia and Canada rosters.');
    this.rngState = seed >>> 0 || 1;
    this.difficulty = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
    this.periodSeconds = Math.max(5, Number(periodSeconds) || 120);
    this.clockScale = 1200 / this.periodSeconds;
    this.rosters = rosters;
    this.elapsed = 0;
    this.tactics=new FiveManTactics();
    this.creaseRoutes=new CreaseRoutes();
    this.fiveOnFive=false;
    this.skatingStates=new SkatingStateController();
    this.situationalSkills=new SituationalSkillRuntime({diagnostics:!!this.options.skillDiagnostics});
    this.eventId = 0;
    this.charge = 0;
    this.shotHold = null;
    this.windupSequence=0;
    this.requireShotRelease = false;
    this.pendingActions = new Map();
    this.faceoffPoint = {x: 0, z: 0};
    this.lastTouch = null;
    this.shotTeam = null;
    this.receptionTeam = null;
    this.passContext = null;
    this.screenPlay = null;
    this.dekeTrackedId = null;
    this.lastShooter = null;
    this.receiveLock = 0;
    this.shotAge = 0;
    this.shotSequence = 0;
    this.shotContext = null;
    this.goalieGoalReaction = null;
    this.goalieShotStats=new GoalieShotStats(this.options.skillStorage);
    this.puckHistory = [];
    this.icing = null;
    this.offsideShotTeam = null;
    this.lastLineChange = {RUS: 0, CAN: 0};
    this.shiftAge = {RUS: 0, CAN: 0};
    this.pendingChanges = {RUS: false, CAN: false};
    this.changePlans = {RUS: null, CAN: null};
    const players = [];
    for (const team of ['RUS', 'CAN']) {
      rosters[team].players.forEach((source, index) => {
        players.push({
          ...source,
          skills:resolvePlayerSkills(source,this.options.skillStorage),
          situationalSkills:resolveSituationalSkills(source,this.options.skillStorage),
          id: source.id || `${team}-${index}`,
          team, index, x: 0, z: 0, vx: 0, vz: 0,
          heading: team === 'RUS' ? 0 : Math.PI, gazeYaw: team === 'RUS' ? 0 : Math.PI,
          stamina: 1, goalie: source.position === 'G',
          stun: 0, action: 'idle', actionTimer: 0, actionDuration: 0, actionContact: 0,
          actionReleased: false, actionAimHeading: team === 'RUS' ? 0 : Math.PI,
          shotType: 'wrist', shotCharge: 0, cooldown: 0,
          ...(source.position==='G'?{goalieForm:newGoalieForm()}:{}),
          aiTimer: this.random() * .35, possessionTime: 0,
          hand: getGrip(source).sign,
        });
      });
    }
    this.allPlayers = players;
    for(const g of players)if(g.goalie&&g.motion33)warmRig71(g.ir40);
    // Roster/editor order is not a position contract: the goalie may appear
    // anywhere in the list. A normal unit is five skaters plus one goalie.
    const active = ['RUS','CAN'].flatMap(team=>[
      ...players.filter(p=>p.team===team&&!p.goalie).slice(0,5),
      ...players.filter(p=>p.team===team&&p.goalie).slice(0,1),
    ]);
    for(const team of ['RUS','CAN'])active.filter(p=>p.team===team&&!p.goalie).forEach((p,index)=>{p.index=index;});
    this.state = {
      players: active,
      bench: players.filter(p => !active.includes(p)),
      puck: {x: 0, z: 0, y: PUCK_H, vx: 0, vz: 0, vy: 0, owner: null},
      controlledId: null,
      score: {RUS: 0, CAN: 0}, shots: {RUS: 0, CAN: 0},
      period: 1, periodSeconds: this.periodSeconds, timeLeft: this.periodSeconds, phase: 'faceoff', phaseTimer: 2.3,
      paused: false, winner: null, playerTeam, cpuMatch: this.options.cpuMatch === true && this.options.mode !== 'shootout',
      attack: {RUS: 1, CAN: -1},
      event: {id: 0, type: 'faceoff', text: 'Стартовое вбрасывание'},
      shotPower: 0, shotFeedback: null, shotWindow:shotTimingWindow(null), hits: {RUS: 0, CAN: 0},
      penalties: [], delayedPenalty:null, penaltyTransit:[], lines: {RUS: 1, CAN: 1}, delayedOffside: null,
      lineChanges: [], lineChangeTime: 0,
      goaliePossession: null,
    };
    this.placeFaceoff();
    if(this.options.mode==='shootout'||this.options.mode==='targets')startShootout(this,this.options);
    return this.state;
  }

  random() {
    this.rngState = (Math.imul(1664525, this.rngState) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  emit(type, text, team, detail) {
    if(this.state.shootout?.phase==='result'&&['save','post','shot','pass'].includes(type))return;
    this.state.event = {id: ++this.eventId, type, text, ...(team ? {team} : {})};
    if(type==='hit')cue(this.state,type,'',detail);else cue(this.state,type,detail||team);
    const practice=this.state.shootout;
    if(practice?.phase==='active'){
      if(type==='shot')practice.shotReleased=true;
      else if(type==='save')completeShootoutAttempt(this,'save','СЕЙВ ВРАТАРЯ');
    }
  }

  restartShootout(){const p=this.state.shootout;if(p?.targetPractice){p.targetsHit=[];p.selectedTarget=null;p.aimZ=0;p.aimY=.60;p.totalShots=0;p.completed=0;p.goals=0;p.saves=0;p.misses=0;p.history=[];p.targetStats=TARGETS.map(()=>({shots:0,hits:0}));p.currentShot=null;p.lastShot=null;p.trajectory=[];}return resetShootoutAttempt(this);}
  setShootoutAutoplay(enabled){if(!this.state.shootout)return false;this.state.shootout.autoplay=!!enabled;return resetShootoutAttempt(this);}

  player(id) { return this.allPlayers.find(p => p.id === id); }
  isComputerTeam(team) { return this.state.cpuMatch || team !== this.state.playerTeam; }
  isVaulting(player){return !player?.goalie&&(player?.benchVaultUntil||0)>this.elapsed;}
  setPaused(value) {
    this.state.paused = Boolean(value);
    if (value) this.cancelAllActions();
  }

  cancelAction(id) {
    this.pendingActions.delete(id);
    const p = this.player(id);
    if(p?.action==='deke'&&this.state.puck.owner===id){
      p.dekeRecovery={elapsed:0,duration:.30,
        elapsedAtCancel:Math.max(0,p.actionDuration-p.actionTimer),actionDuration:p.actionDuration,
        entryShift:p.dekeStartShift??p.stickShift,exitShift:p.stickShift||0,cancelledExitShift:p.stickShift||0};
    }else if(p&&this.state.puck.owner!==id)p.dekeRecovery=null;
    if (p && ['windup','shoot','slapshot','pass','poke','check','deke'].includes(p.action)) {
      p.action = hypot(p.vx,p.vz) > .5 ? 'skate' : 'idle';
      p.actionTimer = p.actionDuration = p.actionContact = p.shotCharge = 0;
      p.actionReleased = false;
    }
    if (this.shotHold?.id === id) {
      this.shotHold = null; this.charge = 0; this.state.shotPower = 0;
      this.requireShotRelease = true;
    }
  }

  cancelAllActions() {
    for (const id of [...this.pendingActions.keys()]) this.cancelAction(id);
    if (this.shotHold) this.cancelAction(this.shotHold.id);
    this.charge = 0; this.state.shotPower = 0;
  }

  beginAction(p, type, payload = {}, human = false) {
    if (!p || p.stun > 0 || this.isVaulting(p) || this.state.paused || this.state.phase !== 'playing' ||
        !this.state.players.includes(p) || this.pendingActions.has(p.id) || p.dekeRecovery) return false;
    const timing = ACTION_TIMING[type];
    if(p.ir40){
      choose40(p,this.elapsed);
      if(type==='shoot'||type==='slapshot'){
        const last=p.lastFinish;
        let bag=p.finishBag||31;
        const options=[0,1,2,3,4].filter(i=>(bag&(1<<i))&&i!==last);
        p.irVariant=options[p.irVariant%options.length];p.finishBag=bag&~(1<<p.irVariant);p.lastFinish=p.irVariant;
      }
    }
    p.action = type; p.actionDuration = timing.duration; p.actionTimer = timing.duration;
    p.actionContact = timing.release; p.actionReleased = false;
    if(type==='pass'&&p.goalie&&p.motion33&&p.ir40){
      p.actionContact=.20;p.actionTimer=p.actionDuration=.46;
    }
    if(p.drawImpact56)delete p.drawImpact56;
    if(p.motion33&&!p.goalie&&['pass','shoot','slapshot'].includes(type)){
      p.load33=null;p.reception33=null;
      const h=p.heading||0,dx=this.state.puck.x-p.x,dz=this.state.puck.z-p.z;
      const turn=twist40(p),end=blade40(p,true);
      p.load33={action:type,heading:h,turn,end,x:dx*Math.sin(h)-dz*Math.cos(h),z:dx*Math.cos(h)+dz*Math.sin(h)};
      if(type!=='slapshot'&&!payload.oneTouch&&this.state.puck.owner===p.id)p.load33.owned57=true;
    }
    this.pendingActions.set(p.id, {type, payload, human});
    return true;
  }

  updatePendingActions(dt) {
    const s = this.state;
    this.puckReleaseRemainder=null;
    for (const [id, pending] of [...this.pendingActions]) {
      const p = this.player(id), possession = !pending.payload.oneTouch&&['shoot','slapshot','pass','deke'].includes(pending.type);
      if (!p || !s.players.includes(p) || p.stun > 0 || this.isVaulting(p) || s.phase !== 'playing' ||
          (possession && s.puck.owner !== id) || (pending.human && s.controlledId !== id)) {
        this.cancelAction(id); continue;
      }
      if(pending.payload.oneTouch){
        if(s.puck.owner||p.actionDuration-p.actionTimer>p.actionContact+.05)this.cancelAction(id);
        continue;
      }
      if(pending.type==='shoot')advanceReboundPocket(p);
      if (p.actionDuration - p.actionTimer + 1e-9 < p.actionContact) continue;
      // A deke keeps native possession for its full animation. It has no puck
      // release or shot/pass event; pending ownership only supplies cancellation.
      if(pending.type==='deke'){this.pendingActions.delete(id);continue;}
      this.pendingActions.delete(id); p.actionReleased = true;
      const a = pending.payload;
      let released=false;
      if (pending.type === 'shoot' || pending.type === 'slapshot') released=this.releaseShot(p,a.power,a.aimZ,a.ai,pending.type,a.shotPlan,a.shotTiming,a.skillShotSpeed||0,false,a.skillShotAccuracy||0);
      else if (pending.type === 'pass') {
        released=a.pointTarget?this.passToPoint(a.pointTarget,{playerId:p.id,speed:a.pointSpeed,release:true}):this.releasePass(p,a.targetId,a.tactical,{windupPass:a.windupPass,passAccuracy:a.skillPassAccuracy||0});
        if(released&&a.inside&&this.passContext)this.passContext.inside=true;
      }
      else if (pending.type === 'poke') {
        const hit=drawClock56(p,s)?.poke?.reach.bottom;
        if(hit)p.drawImpact56={x:hit[0],z:hit[2]};
        released=this.executePoke(p);
      }
      else if (pending.type === 'check') this.executeCheck(p, false);
      if(released)this.puckReleaseRemainder=clamp(p.actionDuration-p.actionTimer-p.actionContact,0,dt);
      if (s.phase !== 'playing') break;
    }
  }

  updateShotInput(input, dt) {
    const s = this.state, p = this.player(s.controlledId);
    s.shotWindow=shotTimingWindow(p&&s.puck.owner===p.id?hotZoneState(p,s,this.elapsed,GOAL_X):null);
    if(this.isVaulting(p)){if(this.shotHold)this.cancelAction(this.shotHold.id);s.shotPower=0;return;}
    if (this.shotHold && (this.shotHold.id !== p?.id || s.puck.owner !== p?.id || p.stun > 0)) this.cancelAction(this.shotHold.id);
    if (this.requireShotRelease) {
      if (!input.shootHeld) this.requireShotRelease = false;
      return;
    }
    if (input.shootHeld && p && !p.goalie && s.puck.owner === p.id && p.stun <= 0 && !this.pendingActions.has(p.id) && !p.dekeRecovery) {
      this.shotHold ||= {id:p.id, seconds:0};
      this.shotHold.seconds += dt;
      this.charge = clamp(this.shotHold.seconds / SHOT_FULL_CHARGE,0,1);
      p.shotCharge = this.charge;
      if (this.shotHold.seconds >= SHOT_HOLD_THRESHOLD) {
        if(p.action!=='windup'){p.skillWindupId=++this.windupSequence;p.skillWindupAt=this.elapsed;}
        p.action = 'windup'; p.shotType = 'slap';
        p.actionDuration = SHOT_HOLD_THRESHOLD; p.actionTimer = SHOT_HOLD_THRESHOLD;
        p.actionContact = 0; p.actionReleased = false;
        const targetZ=s.shootout?.targetPractice?s.shootout.aimZ:(Number(input.aimZ)||0)*(GOAL_WIDTH-PUCK_R-.04);
        p.actionAimHeading = Math.atan2(targetZ-p.z,s.attack[p.team]*(GOAL_X+.25)-p.x);
      }
    }
    s.shotPower = this.charge;
    if (input.shootReleased) {
      if(p&&!s.puck.owner&&this.beginOneTouch(p,'shoot',Number(input.aimZ)||0)){
        this.shotHold=null;this.charge=0;s.shotPower=0;return;
      }
      const held = this.shotHold?.seconds || 0;
      const type = held >= SHOT_HOLD_THRESHOLD ? 'slapshot' : 'shoot';
      const power = type === 'slapshot' ? Math.max(.55,this.charge) : Math.max(.35,Math.min(.58,this.charge));
      const timing=gradeShotTiming(held,s.shotWindow);
      this.shotHold = null; this.charge = 0; s.shotPower = 0;
      if(s.shootout?.targetPractice&&p){const practice=s.shootout,aim=practice.aimZ/(GOAL_WIDTH-PUCK_R-.04);this.executeShot(p,power,aim,false,type,{height:practice.aimY,targetId:practice.selectedTarget},timing);}
      else this.shoot(power,Number(input.aimZ)||0,type,timing);
    }
  }

  update(dt, input = {}) {
    if(this.state.paused||this.state.phase!=='playing')this.pokeQueue=null;
    if (!Number.isFinite(dt) || dt <= 0 || this.state.paused || this.state.phase === 'finished') return;
    // A slow browser cannot move a puck through the entire rink in one update.
    dt = Math.min(dt, .05);
    const s = this.state;
    if(s.shootout?.phase==='complete')return;
    if(s.warmup){advanceLap(this,dt);return;}
    if(s.phase==='playing'&&s.delayedPenalty&&this.player(s.puck.owner)?.team===s.delayedPenalty.team){this.finishDelayedPenalty();return;}
    if(s.shotFeedback){s.shotFeedback.remaining=Math.max(0,s.shotFeedback.remaining-dt);if(!s.shotFeedback.remaining)s.shotFeedback=null;}
    if(s.shootout?.phase==='result'){advanceShootoutResult(this,dt);return;}
    if (s.phase === 'playing') {
      if (s.timeLeft <= 0) { this.endPeriod(); return; }
      dt = Math.min(dt,s.timeLeft);
    }
    this.elapsed += dt;
    if(s.phase==='playing')for(const g of s.players)if(g.goalie)startLow71(g,s,dt);
    if(s.phase==='playing')for(const g of s.players)if(g.goalie)g.drawSet=Math.max(0,(g.drawSet||0)-dt*2);
    for(const t of s.penaltyTransit||[]){
      t.elapsed=Math.min(t.duration,t.elapsed+dt);
      if(!t.skater)continue;
      const p=t.skater,u=t.elapsed/t.duration,progress=u+u*u*(1-u),rate=(1+2*u-3*u*u)/t.duration;
      const dx=t.toX-t.fromX,dz=t.toZ-t.fromZ;
      p.x=t.fromX+dx*progress;p.z=t.fromZ+dz*progress;p.vx=dx*rate;p.vz=dz*rate;
      const turn=Math.atan2(dz,dx)-p.heading;
      p.heading+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-5*dt,5*dt);
      p.gazeYaw=p.heading;p.skateDrive=clamp(2-2*u,0,1);p.skateBrake=clamp((u-.8)*5,0,1);
      if(p.ir40)tick40(p,dt,s);
    }
    s.penaltyTransit=(s.penaltyTransit||[]).filter(t=>t.elapsed<t.duration);
    for(const p of this.allPlayers){
      if(s.puck.owner!==p.id){this.situationalSkills.endControl(p);p.dekeRecovery=null;}
      else if(p.dekeRecovery){
        const recovery=p.dekeRecovery;recovery.elapsed=Math.min(recovery.duration,recovery.elapsed+dt);
      }
    }
    // Retain just the previous pair for this tick, outside the replay data.
    let priorSkates;
    for (const p of s.players) {
      // A restored live shift can bypass the puck-drop callback. Never
      // blend the centre's draw stance into a skating or shooting pose.
      if(s.phase==='playing'&&p.faceoffReady)p.faceoffReady=false;
      p.stun = Math.max(0, p.stun - dt);
      if(p.reception33&&p.id!==s.puck.owner)p.reception33=null;
      if(p.load33&&p.action!==p.load33.action)p.load33=null;
      if(p.motion47&&p.ir40&&!p.goalie&&s.phase==='playing'){
        (priorSkates??=new Map()).set(p,p.edge34?.weight47?.feet);
      }
      if(p.ir40){p.irVault=this.isVaulting(p);tick40(p,dt,s);}
      p.injuryTimer = Math.max(0, (p.injuryTimer||0)-dt);
      if(!p.injuryTimer)p.injurySeverity=0;
      p.receiveTimer = Math.max(0, (p.receiveTimer||0)-dt);
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.actionTimer = Math.max(0, p.actionTimer - dt);
      if(p.drawImpact56&&(!p.actionTimer||p.action!=='poke'))delete p.drawImpact56;
      if(p.drawLoss56&&(p.drawLoss56.clock-s.timeLeft>.075||s.puck.owner===p.id))delete p.drawLoss56;
      if (!p.actionTimer && !p.stun) {p.action = hypot(p.vx, p.vz) > .5 ? 'skate' : 'idle';p.shotCharge=0;}
    }
    for(const p of s.players)if(this.situationalSkills.strength(p,'body_shield',this.elapsed)){
      const threat=this.player(p.skillShieldThreatId);
      if(!threat||!s.players.includes(threat)||threat.stun>0||threat.action!=='poke'||hypot(threat.x-s.puck.x,threat.z-s.puck.z)>2){this.situationalSkills.end(p,'body_shield');p.skillShieldThreatId=null;}
    }
    for(const p of s.players)if(this.situationalSkills.strength(p,'steel_balance',this.elapsed)&&(!p.stun||p.action!=='hit'))this.situationalSkills.end(p,'steel_balance');
    if (s.phase !== 'playing') {
      for(const p of s.players)if(!p.goalie&&!p.celebration?.active){p.skateDrive=0;p.skateBrake=0;this.skatingStates.reset(p);}
      if(s.phase==='penaltyStop'){
        // Keep the actual play in frame during the trip to the penalty box.
        // Clocks stay stopped. No snap to a new line on the whistle.
        for(const p of s.players){
          const x=p.x,z=p.z;
          p.vx*=Math.exp(-5*dt);p.vz*=Math.exp(-5*dt);p.x+=p.vx*dt;p.z+=p.vz*dt;
          this.rinkCollision(p,.38,.12);this.netCollision(p,p.goalie?.28:.42,x,z);
        }
        if(!s.penaltyTransit.length)this.advancePhase();
        return;
      }
      if(s.phase==='goal'){
        updateGoalCelebration(s,dt,this.skatingStates);
        this.shotAge+=dt;
        this.updateGoalieGoalReaction();
        for(const goalie of s.players.filter(p=>p.goalie)){
          goalie.goaliePostBlend=(goalie.goaliePostBlend||0)*Math.exp(-6*dt);
          updateGoalieLateralReach(goalie,{puck:s.puck,carrier:null,visible:false,dt,goalX:-s.attack[goalie.team]*GOAL_X,dir:s.attack[goalie.team]});
          this.updateGoalieCoverage(goalie,dt);
          stepKeeper68(goalie,s,dt);
        }
        this.updatePuck(dt);
      }
      // Skate-off happens during the stoppage. Keep the referee's puck in
      // hand until every penalized player has reached his box and is seated.
      // Then run the complete faceoff countdown, with both clocks stopped.
      if(s.phase==='goal'&&s.goalCelebration?.active)s.phaseTimer=Math.max(s.phaseTimer,.15);
      else if(s.phase!=='faceoff'||!s.penaltyTransit.length)s.phaseTimer -= dt;
      this.charge = 0;
      s.shotPower = 0;
      if (s.phase === 'faceoff') {
        this.updateFaceoff();
        for(const g of s.players)if(g.goalie)stepKeeper68(g,s,dt);
      }
      if (s.phaseTimer <= 0) this.advancePhase();
      return;
    }
    if (s.timeLeft <= 0) { this.endPeriod(); return; }
    dt = Math.min(dt, s.timeLeft);
    s.timeLeft = Math.max(0, s.timeLeft - dt);
    this.updatePenalties(dt);
    for (const p of s.bench){p.stamina=Math.min(1,p.stamina+dt*.12);p.injuryTimer=Math.max(0,(p.injuryTimer||0)-dt);if(!p.injuryTimer)p.injurySeverity=0;}
    const previousPuckX = s.puck.x, previousPuckZ=s.puck.z;
    if(s.shootout?.targetPractice&&s.shootout.phase==='active'){const practice=s.shootout;practice.aimZ=clamp(practice.aimZ+clamp(Number(input.targetAimX)||0,-1,1)*.75*dt,-GOAL_WIDTH+PUCK_R+.04,GOAL_WIDTH-PUCK_R-.04);practice.aimY=clamp(practice.aimY+clamp(Number(input.targetAimY)||0,-1,1)*.6*dt,PUCK_H,GOAL_HEIGHT-PUCK_H);}
    if (input.switchPressed&&!s.shootout&&!s.cpuMatch) this.switchPlayer();
    if(!s.shootout?.autoplay&&!s.cpuMatch)this.updateShotInput(input,dt);
    if(input.dekePressed&&!s.shootout?.autoplay&&!s.cpuMatch)this.oneHandDeke();
    if (input.passPressed&&!s.shootout&&!s.cpuMatch) this.pass(input.passAimX,input.passAimZ);
    if(!s.shootout&&!s.cpuMatch){
      const defender=this.player(s.controlledId),carrier=this.player(s.puck.owner);
      const defending=defender&&!defender.goalie&&carrier&&carrier.team!==defender.team;
      if(!defending||input.bodyCheckPressed||this.pokeQueue?.player!==defender)this.pokeQueue=null;
      if(input.checkPressed&&defending)this.pokeQueue={player:defender,left:.16};
      if(input.checkPressed||(defending&&!input.bodyCheckPressed&&(input.checkHeld||this.pokeQueue))){
        if(this.check()||(this.pokeQueue&&(this.pokeQueue.left-=dt)<=0))this.pokeQueue=null;
      }
    }
    if (input.bodyCheckPressed&&!s.shootout&&!s.cpuMatch) this.bodyCheck();
    if (s.phase !== 'playing') return;
    this.receiveLock = Math.max(0, this.receiveLock - dt);
    this.shotAge += dt;
    const puck = s.puck;
    const carrier = this.player(puck.owner);
    this.updateDelayedChange(dt);
    this.updateScreenPlay(carrier);
    const chasers = {};
    for (const team of ['RUS', 'CAN']) {
      chasers[team] = s.players.filter(p => p.team === team && !p.goalie && !this.isVaulting(p))
        .sort((a, b) => this.distanceToPuck(a) - this.distanceToPuck(b));
    }
    // A skater going over the boards still occupies a roster slot. Keep
    // the other four in formation through the handoff at the bench.
    this.fiveOnFive=!s.shootout&&!carrier?.goalie&&s.players.length===12&&
      (chasers.RUS.length===5&&chasers.CAN.length===5||
       this.skaterCount('RUS')===5&&this.skaterCount('CAN')===5);
    // Practice 3-on-3 uses the same three forward lanes and forecheck
    // priorities. Do not copy special-team or goalie-possession behaviour.
    this.threeOnThree=!s.penalties.length&&!s.shootout&&!carrier?.goalie&&
      chasers.RUS.length===3&&chasers.CAN.length===3;
    const support=this.fiveOnFive||this.threeOnThree;
    this.triangle=support?readTriangle(s,carrier,this.elapsed):null;
    if(!support||this.insideReceiver!==carrier||!carrier||!(carrier.positionalPassCooldownUntil>this.elapsed))
      this.insideReceiver=null;
    let assignments=cornerAssignments(s,carrier,chasers,this.elapsed,this.screenPlay);
    if(support&&!assignments){
      assignments=this.tactics.plan(s,carrier,chasers,this.elapsed,this.passContext,this.screenPlay);
    }else this.tactics.due=0;
    for (const p of s.players) {
      const previousX=p.x,previousZ=p.z,previousHeading=p.heading;
      p.skateDrive=0;p.skateBrake=0;
      if(this.isVaulting(p)){
        p.vx=0;p.vz=0;p.skateDrive=0;p.skateBrake=0;p.action='idle';
      }else if (p.stun > 0) {
        p.vx *= Math.exp(-2.3 * dt);
        p.vz *= Math.exp(-2.3 * dt);
        p.action = 'hit';
      } else if (p.goalie) {
        if(s.delayedPenalty?.leavingId===p.id&&puck.owner!==p.id)this.skateToGate(p,dt);
        else this.updateGoalie(p, dt);
      } else if (p.id === s.controlledId&&!s.shootout?.autoplay&&!s.cpuMatch) {
        const mx = Number(input.moveX) || 0;
        const mz = Number(input.moveZ) || 0;
        // Full sustained drive builds speed naturally. Brake before a reversal.
        const drive=hypot(mx,mz), speed=hypot(p.vx,p.vz);
        const autoSprint=drive>=.8 && speed>=2.4 &&
          mx*p.vx+mz*p.vz>=.82*drive*speed && p.stamina>.08;
        this.skate(p, mx, mz, s.shootout?Boolean(input.sprint):autoSprint, dt);
      } else {
        this.updateSkaterAI(p, carrier, chasers, dt, assignments?.get(p));
      }
      if (s.phase !== 'playing') return;
      if(p.motion33&&!p.goalie&&!p.stun&&!p.irVault){
        // Keep a gap on a retreat. A defender taking backward C-cuts
        // tracks the carrier instead of turning to face his own goal.
        const retreat=p.position==='D'&&carrier&&carrier.team!==p.team&&
          (p.x-carrier.x)*s.attack[p.team]<-.9&&Math.abs(p.x-carrier.x)<12&&
          p.vx*s.attack[p.team]<-.3&&(p.action==='skate'||p.action==='idle');
        const release=p.load33&&p.load33.action===p.action&&!p.actionReleased;
        if(retreat||release){
          const aim=retreat?Math.atan2(carrier.z-p.z,carrier.x-p.x):
            p.shotVariant==='backhand'?p.load33.heading:p.actionAimHeading;
          if(Number.isFinite(aim)){
            const delta=aim-previousHeading,limit=(retreat?4.8:6.5)*dt;
            p.heading=previousHeading+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-limit,limit);
          }
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      this.rinkCollision(p, .38, .12);
      this.netCollision(p,p.goalie?.28:.42,previousX,previousZ);
      p.possessionTime = puck.owner === p.id ? p.possessionTime + dt : 0;
    }
    this.playerCollisions(dt);
    this.protectCatch();
    this.updateDekePerk(this.player(puck.owner));
    for(const p of s.players)if(!p.goalie)this.updateSkaterGaze(p,dt);
    for(const p of s.players){this.netCollision(p,p.goalie?.28:.42);this.rinkCollision(p,.38,.12);}
    if(priorSkates)for(const p of s.players){
      if(priorSkates.has(p))settle47(p,dt,profiles[p.ir40],priorSkates.get(p));
    }
    // Sample the actual velocity after ALL player/board/net responses. Render
    // cadence must not estimate acceleration from 90 Hz velocity stair steps.
    for(const p of s.players)if(!p.goalie)this.skatingStates.update(p,dt,{enabled:!this.isVaulting(p)});
    this.updatePendingActions(dt);
    if (s.phase !== 'playing') return;
    receive57(s,this.passContext,dt);
    this.stepDuration71=dt;
    this.updatePuck(this.puckReleaseRemainder??dt);
    // Keep the recovery through its endpoint's owned-puck body sweep, then
    // release the action guard once native contact has reached the ready pose.
    for(const p of s.players)if(p.dekeRecovery&&p.dekeRecovery.elapsed+1e-9>=p.dekeRecovery.duration)p.dekeRecovery=null;
    for(const g of s.players)if(g.goalie)endLow71(g,s,dt);
    recordPuckPoint(s.shootout,s.puck);
    if (s.phase === 'playing'&&!s.shootout) this.updateRules(previousPuckX,previousPuckZ,priorSkates);
    if (s.phase === 'playing'&&!s.shootout) this.updateLineChanges(dt);
    if(s.shootout)updateShootoutAttempt(this);
    if (s.phase === 'playing' && s.timeLeft <= 0) this.endPeriod();
  }

  updateSkaterGaze(p,dt) {
    if(!p||p.goalie||!Number.isFinite(dt)||dt<=0)return;
    const heading=Number.isFinite(p.heading)?p.heading:0;
    const dir=this.state.attack[p.team];
    const attacking=dir&&(this.state.puck.owner===p.id)&&dir*p.x>GOAL_X-20;
    const goalie=attacking?this.state.players.find(q=>q.goalie&&q.team!==p.team&&Math.abs(q.x-dir*GOAL_X)<5):null;
    const target=attacking?Math.atan2((goalie?.z??0)-p.z,(goalie?.x??dir*GOAL_X)-p.x):heading;
    const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
    const limitedTarget=heading+clamp(delta(target,heading),-1.05,1.05);
    const current=Number.isFinite(p.gazeYaw)?p.gazeYaw:heading;
    p.gazeYaw=current+clamp(delta(limitedTarget,current),-2.5*dt,2.5*dt);
  }

  distanceToPuck(p) {
    const puck = this.state.puck;
    return hypot(p.x - puck.x, p.z - puck.z);
  }

  skate(p, mx, mz, sprint, dt, route=null) {
    let magnitude = hypot(mx, mz);
    if (magnitude > 1) { mx /= magnitude; mz /= magnitude; magnitude = 1; }
    observeSkillSkating(this,p,mx,mz,sprint,dt);
    p.skateDrive=magnitude;p.skateBrake=magnitude>.04&&hypot(p.vx,p.vz)>.5?clamp(-(mx*p.vx+mz*p.vz)/hypot(p.vx,p.vz),0,1):0;
    const opponent = this.isComputerTeam(p.team);
    const sprinting = sprint && magnitude > .1 && p.stamina > .08;
    // Skating drains stamina five times slower than the previous tuning.
    p.stamina = clamp(p.stamina + dt * (sprinting ? -.016 : magnitude > .2 ? -.0016 : .06), 0, 1);
    const injuryFactor=p.injuryTimer>0?1-.18*clamp(p.injurySeverity||0,0,1):1;
    const boost=sprinting&&!opponent?sprintBoost57(p,this.state,mx,mz):0;
    const maxSpeed = (sprinting ? 8.7 : 6.6) * (opponent ? this.difficulty.speed : 1) * (.85 + .15 * p.stamina)*injuryFactor*(1+.08*boost);
    const acc = (sprinting ? 13 : SKATE_ACCELERATION)*(this.state.puck.owner===p.id?1+this.situationalSkills.acceleration(p,this.elapsed):1)*(1+.12*boost);
    if (magnitude > .04) {
      const tx = mx * maxSpeed, tz = mz * maxSpeed;
      const dx = tx - p.vx, dz = tz - p.vz;
      const delta = hypot(dx, dz);
      const factor = Math.min(1, acc * dt / Math.max(.001, delta));
      let dvx=dx*factor,dvz=dz*factor;
      const speed=hypot(p.vx,p.vz),control=this.state.puck.owner===p.id?this.situationalSkills.strength(p,'speed_control',this.elapsed):0;
      const radial=speed>.1?(dvx*p.vx+dvz*p.vz)/speed:0;
      if(radial<0&&control){const kept=-radial*SKILL_DEFINITIONS.speed_control.maximum*control;dvx+=p.vx/speed*kept;dvz+=p.vz/speed*kept;}
      p.vx += dvx;
      p.vz += dvz;
      const updatedSpeed=hypot(p.vx,p.vz);if(control&&speed<=maxSpeed&&updatedSpeed>maxSpeed){p.vx*=maxSpeed/updatedSpeed;p.vz*=maxSpeed/updatedSpeed;}
      // Edges take time to turn; preserve momentum rather than teleporting velocity.
      const desired = route&&route.faceX*route.faceX+route.faceZ*route.faceZ>.001
        ? Math.atan2(route.faceZ,route.faceX) : Math.atan2(mz, mx);
      const diff = Math.atan2(Math.sin(desired - p.heading), Math.cos(desired - p.heading));
      // A reversed input first brakes the moving body. Bound its facing turn
      // as well: the old proportional update could spin 1800 degrees/second.
      const maxYawRate=6-2.4*clamp(updatedSpeed/8.7,0,1);
      p.heading += clamp(diff*(1-Math.exp(-10*dt)),-maxYawRate*dt,maxYawRate*dt);
    } else {
      // Releasing input is an edge glide. Opposing input still uses the
      // existing acceleration-limited hockey stop above.
      const drag = Math.exp(-.18 * dt);
      p.vx *= drag; p.vz *= drag;
    }
  }

  moveToward(p, x, z, dt, sprint = false, slow = 1) {
    const dx = x - p.x, dz = z - p.z, distance = hypot(dx, dz);
    const [nx, nz] = normalize(dx, dz);
    const near = Math.min(slow, distance / 1.4);
    const boost=sprint&&distance>2.5;
    let mx=nx*near,mz=nz*near;
    if((this.fiveOnFive||this.threeOnThree)&&!p.goalie&&!(p.lineChangeId&&distance<1.1)){
      [mx,mz]=steerTraffic(this.state,p,mx,mz,boost,this.elapsed,this.passContext);
    }
    // Ordinary traffic yields to the puck battle. A goalie defending
    // the net remains an obstacle, including during a short-handed rush.
    const route=this.creaseRoutes.steer(this.state,p,mx,mz,boost,this.elapsed);
    this.skate(p,route?.x??mx,route?.z??mz,boost,dt,route);
  }

  updateSkaterAI(p, carrier, chasers, dt, assignment) {
    const s = this.state, puck = s.puck, dir = s.attack[p.team];
    if(this.isVaulting(p)){p.vx=0;p.vz=0;p.skateDrive=0;return;}
    if(carrier?.goalie&&p.team!==carrier.team&&puck.owner===carrier.id){
      const dx=p.x-carrier.x,dz=p.z-carrier.z,d=hypot(dx,dz);
      // Break off the forecheck. Peel around the goalie and return to the slot.
      const flank=Math.abs(dz)>.25?Math.sign(dz):p.index%2?1:-1;
      const tx=carrier.x-dir*(p.position==='D'?10:4.7),tz=carrier.z+flank*(2.5+.65*(p.index%3));
      if(d<3.6){this.skate(p,-dir*.56,flank*.65,false,dt);p.skateBrake=Math.max(p.skateBrake,.65);}
      else this.moveToward(p,tx,tz,dt,false);
      return;
    }
    if(p.dekeRecovery){this.skate(p,0,0,false,dt);return;}
    p.aiTimer -= dt;
    if(this.pendingActions.get(p.id)?.payload.oneTouch){this.skate(p,0,0,false,dt);return;}
    if(p.action==='block'&&p.actionTimer>0){p.vx*=Math.exp(-8*dt);p.vz*=Math.exp(-8*dt);return;}
    let block=!s.shootout&&p.cooldown<=0&&!this.pendingActions.has(p.id)?shotBlockOpportunity(p,puck,this.shotTeam):null;
    // A wind-up cue gives a defender limited time to prepare for the
    // projected lane; the puck itself still has to make physical contact.
    if(!block&&!s.shootout&&p.position==='D'&&p.cooldown<=0&&!this.pendingActions.has(p.id)&&puck.owner){
      const shooter=this.player(puck.owner),pending=this.pendingActions.get(puck.owner);
      if(shooter&&shooter.team!==p.team&&['shoot','slapshot'].includes(pending?.type)){
        const lead=clamp(shooter.actionContact-(shooter.actionDuration-shooter.actionTimer),0,.25);
        const power=clamp(Number.isFinite(pending.payload.power)?pending.payload.power:.5,.1,1);
        const speed=pending.type==='slapshot'?29+power*14:22+power*12;
        const origin=stickContactWorld(shooter,{release:true});
        const aim=Number.isFinite(shooter.actionAimHeading)?shooter.actionAimHeading:shooter.heading;
        const projected={...origin,owner:null,vx:Math.cos(aim)*speed,vz:Math.sin(aim)*speed};
        block=shotBlockOpportunity(p,projected,shooter.team,{leadTime:lead});
      }
    }
    if(!block&&!s.shootout&&p.position==='D'&&p.cooldown<=0&&puck.owner){
      const shooter=this.player(puck.owner);
      if(shooter&&shooter.team!==p.team&&shooter.action==='windup'&&shooter.skillWindupId&&p.lastWindupCue!==shooter.skillWindupId){
        const origin=stickContactWorld(shooter),aim=shooter.actionAimHeading??shooter.heading;
        const projected={...origin,owner:null,vx:Math.cos(aim)*36,vz:Math.sin(aim)*36};
        const opportunity=shotBlockOpportunity(p,projected,shooter.team,{leadTime:.25});
        if(opportunity){p.lastWindupCue=shooter.skillWindupId;if(this.random()<.45)block=opportunity;}
      }
    }
    if(block){p.action='block';p.actionDuration=.72;p.actionTimer=.72;p.blockStartedAt=this.elapsed;p.blockStyle=block.style;p.cooldown=1.2;p.heading=Math.atan2(puck.z-p.z,puck.x-p.x);return;}
    const ranking = chasers[p.team].indexOf(p);
    // Tag up during a delayed offside; support skaters do not wait illegally in-zone.
    if (s.delayedOffside === p.team && p.x * dir > RINK.blueLineX - 1.3) {
      this.moveToward(p, dir * (RINK.blueLineX - 2), p.z, dt, true);
      return;
    }
    const changing=s.lineChanges.find(change=>change.playerOutId===p.id&&change.phase==='exit'&&!change.suspended);
    if(changing&&puck.owner!==p.id){
      const gate=changing.exitPosition;
      const d=hypot(p.x-gate.x,p.z-gate.z);
      const wait=d<5 && d>1 && s.players.some(q=>{
        if(q===p||q.team!==p.team||!q.lineChangeId&&!(q.shiftEntryUntil>this.elapsed))return false;
        const ahead=hypot(q.x-gate.x,q.z-gate.z);
        return ahead<d||ahead===d&&q.index<p.index;
      });
      if(wait)this.moveToward(p,gate.x-dir*2.15,gate.z+1.6,dt,false);
      else this.moveToward(p,gate.x,gate.z,dt,false);
      return;
    }
    if(p.shiftEntryUntil>this.elapsed&&puck.owner!==p.id){
      const gate=this.lineChangeGate(p.team);
      this.moveToward(p,clamp(gate.x+dir,-8,8),-9.7,dt,false);
      return;
    }
    if (puck.owner === p.id) {
      const enemyGoalDistance = GOAL_X - dir * p.x;
      const nearEnemies = s.players.filter(q => q.team !== p.team && !q.goalie && hypot(q.x - p.x, q.z - p.z) < 2.4);
      // On a turnover teammates can still be exiting the offensive zone.
      // Curl along the blue line until they have tagged up. Leave whistle
      // decisions and all manual skating to the ordinary rules and controls.
      if(!s.shootout && puck.x*dir<=RINK.blueLineX && puck.x*dir>RINK.blueLineX-4.4 &&
         !this.pendingActions.has(p.id) && p.action!=='windup' &&
         s.players.some(q=>q.team===p.team&&q!==p&&!q.goalie&&q.x*dir>RINK.blueLineX+.1)){
        const lane=(Math.sign(p.z)||this.tactics.side[p.team])*6.8;
        this.moveToward(p,dir*(RINK.blueLineX-4.1),lane,dt,false);
        return;
      }
      const field=s.players.filter(q=>!this.isVaulting(q));
      const leading=enemyGoalDistance>.8&&dir*p.vx>1&&field.every(q=>q===p||q.goalie||dir*(p.x-q.x)>.8);
      // An open receiver arriving on a cross-ice pass already has a shooting
      // window. Don't start a solo run and wait for the keeper to recover.
      const quickAfterPass=!s.shootout&&(p.quickShotUntil||0)>this.elapsed&&enemyGoalDistance<12;
      const rush=this.tactics.rush(s,p,this.elapsed);
      const tri=this.triangle;
      if(tri&&tri.carrier===p&&!quickAfterPass&&tri.near<3.95&&tri.x>9.6&&
         p.action!=='windup'&&!this.pendingActions.has(p.id)&&p.possessionTime>.25&&
         !(p.positionalPassCooldownUntil>this.elapsed)&&openTrailer(s,tri)&&this.executePass(p,tri.trailer.id)){
        const pass=this.pendingActions.get(p.id).payload;
        pass.rush=true;pass.inside=true;
        return;
      }
      if(rush&&!quickAfterPass&&rush.count===1&&!this.pendingActions.has(p.id)&&
         p.action!=='windup'&&this.tactics.canFeed(s,p,rush)&&this.executePass(p,rush.wing.id)){
        this.pendingActions.get(p.id).payload.rush=true;
        return;
      }
      const clearBreakaway=!s.shootout&&!quickAfterPass&&(leading||hasClearBreakaway(p,field,s.attack,GOAL_X));
      if(clearBreakaway){
        // Commit this clean chance to the carrier. Tactical/random backpasses
        // and a trailing screen must not take priority over attacking the net.
        const pending=this.pendingActions.get(p.id);
        if(pending?.type==='pass'&&pending.payload.rush)return;
        if(pending?.type==='pass'&&(!pending.human||s.cpuMatch))this.cancelAction(p.id);
        if(p.action==='windup'&&Number.isFinite(p.aiWindupUntil)){p.aiWindupUntil=null;this.cancelAction(p.id);}
        const run=p.soloRun??={side:Math.sign(p.z)|| (this.random()<.5?-1:1),back:this.random()<.44,range:3.55+this.random()*1.05};
        // Make one choice during the two-man break, using the existing
        // possession's variation. Never replace a lone finish by a backpass.
        if(!pending&&rush&&!rush.count&&!run.back&&this.tactics.canFeed(s,p,rush)&&this.executePass(p,rush.wing.id)){
          this.pendingActions.get(p.id).payload.rush=true;
          return;
        }
        let cut=clamp((7.6-enemyGoalDistance)/3.3,0,1);
        if(p.motion33){
          const keeper=s.players.find(q=>q.goalie&&q.team!==p.team);
          const bite=keeper?clamp(run.side*keeper.z*1.6,0,1):0;
          cut=clamp(cut+.14*bite,0,1);
          cut=cut*cut*(3-2*cut);
          // Sell the near side once, then cut across the closing goalie.
          if(!run.committed&&cut>.31){
            if(keeper&&Math.abs(keeper.z)>.22)run.side=Math.sign(keeper.z);
            run.committed=true;
          }
        }
        if(!this.pendingActions.has(p.id))p.stickShift+=((run.back?cut:1-cut)*.83-p.stickShift)*Math.min(1,dt*22);
        if(!this.pendingActions.has(p.id)&&enemyGoalDistance<=run.range&&Math.abs(p.z)<3.7&&p.possessionTime>.12){
          const goalie=s.players.find(q=>q.goalie&&q.team!==p.team);
          const side=openShotSide(p,goalie,dir*GOAL_X)||(this.random()<.5?-1:1);
          if(this.executeShot(p,.55+this.random()*.25,side*(.65+this.random()*.2),true,'shoot'))return;
        }
        this.moveToward(p,dir*(GOAL_X-2.1),run.side*(1.15-2.15*cut),dt,true);
        return;
      }
      if(p.action==='windup'&&Number.isFinite(p.aiWindupUntil)){
        if(this.canUseHiddenPass(p)&&this.executePass(p)){p.aiWindupUntil=null;return;}
        if(this.elapsed>=p.aiWindupUntil){
          const aim=p.aiWindupAim||0;p.aiWindupUntil=null;
          this.executeShot(p,.65,aim,true,'slapshot',null,gradeShotTiming(.55));return;
        }
        this.skate(p,0,0,false,dt);return;
      }
      if (p.aiTimer <= 0 && (!(p.quickShotUntil>this.elapsed) || this.elapsed>=(p.quickShotReadyAt||0))) {
        p.aiTimer = .3 + this.random() * .35 + this.difficulty.reaction;
        const urgency=p.motion33&&s.period>=3&&s.timeLeft<this.periodSeconds*.22?
          Math.sign(s.score[other(p.team)]-s.score[p.team]):0;
        const shotChance=quickAfterPass?1:(enemyGoalDistance<11?.82:.48)+.14*urgency;
        const screenPending=!s.shootout&&!quickAfterPass&&!nearEnemies.length&&enemyGoalDistance>10&&this.screenSetupPending(p);
        if(!s.shootout&&!quickAfterPass&&!screenPending&&p.possessionTime>.25){
          const pass=findOddManPass({carrier:p,players:s.players,attack:s.attack,goalLineX:GOAL_X});
          if(pass&&this.executePass(p,pass.targetId))return;
          if(p.possessionTime>.35&&(p.positionalPassCooldownUntil||0)<=this.elapsed){
            const slot=slotReceiver(p,field,dir);
            if(slot&&this.executePass(p,slot.id))return;
            const positional=findPositionalPass({carrier:p,players:s.players,attack:s.attack,goalLineX:GOAL_X});
            if(positional&&this.random()<.6&&this.executePass(p,positional.targetId))return;
          }
        }
        // In a shootout the shooter can advance without defenders; a long
        // unscreened shot gives the goalie an unrealistically easy read.
        const shotRange=s.shootout?5.8:20;
        const advancing=!s.shootout&&!quickAfterPass&&enemyGoalDistance>11&&!nearEnemies.length&&hasOddManRush(p,s.players,s.attack,GOAL_X);
        if (!advancing&&!screenPending&&enemyGoalDistance > (s.shootout?2.2:.8) && enemyGoalDistance < shotRange && Math.abs(p.z) < 8.5 && p.possessionTime > (quickAfterPass?.08:.45) && this.random() < shotChance) {
          if(s.shootout){
            const goalie=s.players.find(q=>q.team!==p.team&&q.goalie);
            const plan=chooseShootoutShot({shooter:p,goalie,goalX:dir*GOAL_X,random:()=>this.random()});
            this.executeShot(p,plan.power,plan.aim,true,plan.type,plan);
          }else{
            const goalie=s.players.find(q=>q.team!==p.team&&q.goalie);
            // An attacker who has looked towards the goalie can sometimes
            // choose the more open side; execution still has real dispersion.
            const readsGoalie=goalie&&gazeAccuracyScale(p,goalie.x,goalie.z)<1.08;
            const openSide=(quickAfterPass||(readsGoalie&&this.random()<.65))?openShotSide(p,goalie,dir*GOAL_X):0;
            const aim = (openSide||(this.random() < .5 ? -1 : 1)) * (.65 + this.random() * .3);
            const aimHeading=Math.atan2(aim*(GOAL_WIDTH-PUCK_R-.04)-p.z,dir*GOAL_X-p.x),origin=stickContactWorld(p);
            const projected={...origin,owner:null,vx:Math.cos(aimHeading)*36,vz:Math.sin(aimHeading)*36};
            const potentialBlocker=s.players.some(q=>q.team!==p.team&&!q.goalie&&!q.stun&&!!shotBlockOpportunity(q,projected,p.team,{leadTime:.25,allowAnySkater:true}));
            if(!quickAfterPass&&enemyGoalDistance>6&&potentialBlocker&&s.players.some(q=>q.team===p.team&&!q.goalie&&q!==p)&&this.random()<(p.motion33?.28:.10)){
              p.action='windup';p.actionDuration=.65;p.actionTimer=.65;p.actionContact=0;p.shotCharge=.65;
              p.actionAimHeading=aimHeading;p.skillWindupId=++this.windupSequence;p.skillWindupAt=this.elapsed;p.aiWindupUntil=this.elapsed+.55;p.aiWindupAim=aim;
              return;
            }
            this.executeShot(p, .45 + this.random() * .5, aim, true);
          }
          return;
        }
        // A speculative bailout cannot override a closed lane while both
        // skaters are moving through the blue line.
        if (!screenPending&&(nearEnemies.length || enemyGoalDistance < 0 || (this.random() < .14&&(!rush||rush.x>12))) && p.possessionTime > .8) {
          const target=tri&&this.choosePassTarget(p);
          // When a wing is still drifting wide a speculative pass can
          // travel for nearly a second. Keep possession and read again.
          if(target&&!nearEnemies.length&&Math.abs(target.z-p.z)>9&&
             (target.z-p.z)*target.vz>0)p.aiTimer=.18;
          else if (this.executePass(p)) return;
        }
      }
      let tx = dir * (s.shootout ? 22.5 : 19.5);
      let tz = Math.sin(this.elapsed * .5 + p.index * 1.4) * 2.8;
      if(rush?.outside&&!this.pendingActions.has(p.id)){
        const flank=clamp(p.z+2.9*rush.outside,-9.6,9.6);
        this.moveToward(p,p.x+dir*4.2,flank,dt,true);
        return;
      }
      if (enemyGoalDistance < 2) { tx = dir * 19; tz = Math.sign(p.z || 1) * 6.2; }
      const obstacle = nearEnemies[0];
      if (obstacle && (obstacle.x - p.x) * dir > -.4) tz += p.z >= obstacle.z ? 3 : -3;
      this.moveToward(p, tx, clamp(tz, -8, 8), dt, enemyGoalDistance > 17);
      return;
    }
    if (!carrier) {
      // The CPU uses the same pre-contact command and geometric timing checks
      // as the controlled skater; no puck is redirected until blade contact.
      if(!s.shootout&&this.passContext?.targetId===p.id&&this.passContext.team===p.team&&!this.pendingActions.has(p.id)){
        const depth=GOAL_X-dir*p.x,goalie=s.players.find(q=>q.goalie&&q.team!==p.team);
        const kind=depth<12?'shoot':'pass',side=kind==='shoot'?openShotSide(p,goalie,dir*GOAL_X)*.8:0;
        if((!p.motion47||hypot(p.vx,p.vz)<1.4)&&this.beginOneTouch(p,kind,side))return;
        // Keep the offered blade on the passing line. Once the feed has
        // gone past or bounced, resume chasing the live puck.
        if(p.motion47&&this.elapsed-this.passContext.releasedAt<2){
          const blade=stickContactWorld(p);
          const dx=blade.x-puck.x,dz=blade.z-puck.z;
          const vx=puck.vx-p.vx,vz=puck.vz-p.vz;
          const t=(dx*vx+dz*vz)/(vx*vx+vz*vz||1);
          if(t>0&&t<2&&hypot(dx-vx*t,dz-vz*t)<.8){this.skate(p,0,0,false,dt);return;}
        }
        // If the pass is already headed to a stationary blade, hold position
        // briefly instead of skating into it before the contact window.
        const passTarget=kind==='pass'?this.choosePassTarget(p):null;
        if((kind==='shoot'||passTarget)&&hypot(p.vx,p.vz)<1.3){
          const timing=ACTION_TIMING[kind],aim=kind==='pass'?Math.atan2(passTarget.z-p.z,passTarget.x-p.x):Math.atan2(side*(GOAL_WIDTH-PUCK_R-.04)-p.z,dir*GOAL_X-p.x);
          const blade=stickContactWorld({...p,action:kind,shotVariant:null,actionDuration:timing.duration,actionTimer:timing.duration,actionContact:timing.release,actionAimHeading:aim},{release:true});
          const dx=blade.x-puck.x,dz=blade.z-puck.z,v2=puck.vx*puck.vx+puck.vz*puck.vz;
          const t=v2>25?(dx*puck.vx+dz*puck.vz)/v2:-1,miss=hypot(dx-puck.vx*t,dz-puck.vz*t);
          if(t>timing.release+.055&&t<.7&&miss<.22){this.skate(p,0,0,false,dt);return;}
        }
      }
      if (assignment&&!assignment.pressure) {
        this.moveToward(p,assignment.x,assignment.z,dt);
      } else if (assignment?.pressure || ranking < 2) {
        const time = clamp(this.distanceToPuck(p) / 8, .05, .65);
        const predictedX = clamp(puck.x + puck.vx * time * .42, -28, 28);
        const predictedZ = clamp(puck.z + puck.vz * time * .42, -11, 11);
        this.moveToward(p, predictedX, predictedZ, dt, assignment?.pressure || ranking === 0);
      } else {
        this.supportPosition(p, puck.x, puck.z, dt, false);
      }
      return;
    }
    if(carrier.goalie&&carrier.team===p.team&&p.index>=3){
      // Split the defence either side of the crease to offer a short pass.
      this.moveToward(p,carrier.x+dir*3.1,p.index===3?-5:5,dt,false);
      return;
    }
    if(assignment?.support){
      this.supportPosition(p,carrier.x,carrier.z,dt,true,assignment);
      return;
    }
    if(assignment&&!assignment.pressure){
      this.moveToward(p,assignment.x,assignment.z,dt,false);
      return;
    }
    if (carrier.team === p.team) {
      this.supportPosition(p, carrier.x, carrier.z, dt, true);
      return;
    }
    if (assignment?.pressure || ranking === 0 || (ranking === 1 && dir * carrier.x < -12)) {
      const lead = .15 + this.difficulty.reaction * .3;
      this.moveToward(p, carrier.x + carrier.vx * lead, carrier.z + carrier.vz * lead, dt, true);
      if (p.cooldown <= 0 && this.distanceToPuck(p) < 1.8 && this.random() < dt * (this.isComputerTeam(p.team) ? 1.7 : .5)) {
        // Try a timed stick check when facing the puck; retain physical checks
        // as an alternative rather than turning every challenge into a hit.
        const dx=puck.x-p.x,dz=puck.z-p.z,d=Math.hypot(dx,dz);
        const forward=(dx*Math.cos(p.heading)+dz*Math.sin(p.heading))/Math.max(.01,d);
        if(d<1.65&&forward>.2&&this.random()<.7){
          p.actionAimHeading=p.heading;
          if(this.beginAction(p,'poke',{},false)){p.cooldown=.38;return;}
        } else {
          // A teammate crossing the lane can screen the carrier. Don't lunge
          // at a closer opponent without the puck or check empty ice.
          this.executeCheck(p,true,carrier);
        }
      }
    } else {
      // Keep a defensive box between the puck and our net.
      const ownX = -dir * 23;
      const lane = [-5.2, 5.2, 0, -3.7, 3.7][p.index] || 0;
      const defenseX = clamp(carrier.x - dir * (p.index >= 3 ? 7 : 4.5), -23, 23);
      const tx = dir * carrier.x < -16 ? ownX + dir * 2 : defenseX;
      this.moveToward(p, tx, clamp(carrier.z * .4 + lane * .65, -9, 9), dt, false);
    }
  }

  supportPosition(p, x, z, dt, possession, assignment) {
    const dir = this.state.attack[p.team];
    if(possession&&!this.state.shootout&&dir*this.state.puck.x<=RINK.blueLineX&&p.x*dir>RINK.blueLineX+.1){
      // Take the short route out first. A screen or cross-ice support target
      // must not keep the puck carrier circling outside the zone.
      this.moveToward(p,dir*(RINK.blueLineX-2.2),p.z,dt,true);
      return;
    }
    const tri=this.triangle;
    if(possession&&tri?.wing&&(tri.trailer===p||tri.wing===p)){
      const late=p===tri.trailer;
      let tx=late?tri.x+1.6:tri.x+4;
      const remaining=RINK.blueLineX-dir*this.state.puck.x;
      if(remaining>=0){
        tx=Math.min(tx,RINK.blueLineX-1.5);
        // Preserve the entry brake when the support skater would win
        // the race to blue. Avoid braking both wingers behind the puck.
        const gap=RINK.blueLineX-dir*p.x,speed=dir*p.vx;
        if(speed>.5&&gap<speed*speed/(2*SKATE_ACCELERATION)+.55&&
           remaining*speed>Math.max(0,gap)*Math.max(0,dir*tri.carrier.vx)){
          this.skate(p,-dir,0,false,dt);return;
        }
      }
      this.moveToward(p,dir*tx,late?tri.trailZ:tri.wideZ,dt,p.x*dir<tri.x-(late?1.6:.25));
      return;
    }
    // Once the inside man receives, keep the passer on his own side
    // of the play. A fixed slot by line index can send him back across
    // the receiver on the opposite wing.
    const receiver=this.insideReceiver;
    if(possession&&receiver&&dir*x>RINK.blueLineX&&dir*x<18&&p.position!=='D'&&Math.abs(p.z)>3&&
       dir*(p.x-x)>-2.5&&dir*(p.x-x)<5.5&&p.z*(p.z-z)>0){
      const side=Math.sign(p.z),depth=dir*x;
      this.moveToward(p,dir*Math.min(22,depth+4.5),side*clamp(7.5-(depth-12)*.38,4.2,7.5),dt,false);
      return;
    }
    if(possession&&dir*this.state.puck.x>RINK.blueLineX){
      const rush=this.tactics.rush(this.state,this.player(this.state.puck.owner),this.elapsed);
      if(rush?.wing===p){
        this.moveToward(p,dir*Math.min(22,rush.x+4),rush.lane,dt,p.x*dir<rush.x+.25);
        return;
      }
    }
    const screen=this.screenPlay;
    if(possession&&screen?.enabled&&screen.centerId===p.id&&screen.team===p.team&&
       dir*this.state.puck.x>RINK.blueLineX){
      const goalie=this.state.players.find(q=>q.goalie&&q.team!==p.team),goalX=dir*GOAL_X;
      if(goalie){
        const targetX=goalX-dir*2.5,denom=(x-goalie.x);
        const t=Math.abs(denom)>.2?clamp((targetX-goalie.x)/denom,0,1):0;
        const targetZ=clamp(goalie.z+(z-goalie.z)*t,-2.8,2.8);
        this.moveToward(p,targetX,targetZ,dt,true);return;
      }
    }
    const lanes = [-5.8, 5.8, 0, -6, 6, 0];
    const offsets = [4.5, 5.5, 1.5, -6.5, -7.5, -2.5];
    let tx = x + dir * (offsets[p.index] ?? -5) * (possession ? 1 : .65);
    if (dir * x > 15) tx = dir * (p.index >= 3 ? 14 : 21 - p.index * 1.2);
    if(assignment?.x!=null)tx=assignment.x;
    // Use the actual puck for zone entry. At full stride an AI winger needs
    // several metres to stop; a target just short of blue is too late.
    const entryX=possession?this.state.puck.x:x;
    if (dir * entryX <= RINK.blueLineX) {
      tx = dir * Math.min(dir * tx, RINK.blueLineX - 1.5);
      const speed=p.vx*dir;
      if(possession&&speed>.5&&RINK.blueLineX-p.x*dir<speed*speed/(2*SKATE_ACCELERATION)+.55){
        this.skate(p,-dir,0,false,dt);
        return;
      }
    }
    let tz = assignment?.z ?? (lanes[p.index] ?? 0) * .78 + z * .15;
    if(!assignment&&p.motion33&&possession&&dir*x>RINK.blueLineX+1&&p.index<3){
      // A weak-side winger attacks rebounds. Other forwards look for a
      // lane with enough space both at the receiver and along the pass.
      if(p.index<2&&Math.sign(tz)*z<-.5&&dir*x>15){
        tx=dir*(GOAL_X-2.85);tz=Math.sign(tz)*1.58;
      }else{
        let best=-Infinity,open=tz;
        for(const offset of [0,-1.85,1.85]){
          const lane=tz+offset,dx=tx-x,dz=lane-z;
          let space=4;
          for(const q of this.state.players){
            if(q===p||q.goalie)continue;
            const u=q.team===p.team?1:clamp(((q.x-x)*dx+(q.z-z)*dz)/(dx*dx+dz*dz||1),.2,1);
            space=Math.min(space,hypot(q.x-x-u*dx,q.z-z-u*dz));
          }
          const score=space-.19*Math.abs(offset)-.09*Math.abs(lane-p.z);
          if(score>best){best=score;open=lane;}
        }
        tz=open;
      }
    }
    this.moveToward(p, clamp(tx, -24, 24), clamp(tz, -9, 9), dt, false);
  }

  updateScreenPlay(carrier){
    const s=this.state;if(s.shootout){this.screenPlay=null;return;}
    if(!carrier||carrier.goalie)return;
    const dir=s.attack[carrier.team],depth=GOAL_X-dir*carrier.x;
    if(depth>20||depth<1){this.screenPlay=null;return;}
    if(this.screenPlay?.team===carrier.team)return;
    const center=s.players.find(p=>p.team===carrier.team&&p.position==='C'&&p.id!==carrier.id&&p.id!==s.controlledId&&!p.lineChangeId&&!this.isVaulting(p));
    this.screenPlay=center?{team:carrier.team,centerId:center.id,enabled:this.random()<screenDecisionProbability(center),startedAt:this.elapsed}:{team:carrier.team,centerId:null,enabled:false};
  }

  screenSetupPending(carrier){
    const screen=this.screenPlay;
    if(!screen?.enabled||screen.team!==carrier.team||!Number.isFinite(screen.startedAt)||this.elapsed-screen.startedAt>1.8)return false;
    // Preserve quick odd-man breaks: the wait is only for a settled attack.
    if(this.state.players.filter(q=>q.team===carrier.team&&!q.goalie&&!this.isVaulting(q)).length<4)return false;
    const center=this.player(screen.centerId),goalie=this.state.players.find(q=>q.goalie&&q.team!==carrier.team);
    if(!center||!this.state.players.includes(center)||center.stun>0||center.id===carrier.id||!goalie)return false;
    const dir=this.state.attack[carrier.team],targetX=dir*(GOAL_X-2.5),denom=carrier.x-goalie.x;
    const t=Math.abs(denom)>.2?clamp((targetX-goalie.x)/denom,0,1):0;
    const targetZ=clamp(goalie.z+(carrier.z-goalie.z)*t,-2.8,2.8),distance=hypot(center.x-targetX,center.z-targetZ);
    return distance>.6&&distance<7;
  }

  updateDekePerk(carrier){
    if(this.dekeTrackedId&&this.dekeTrackedId!==carrier?.id){const previous=this.player(this.dekeTrackedId);if(previous)previous.dekeWatch=null;}
    this.dekeTrackedId=carrier?.id||null;
    if(!carrier||carrier.goalie||carrier.stun>0)return;
    const dir=this.state.attack[carrier.team],watch=carrier.dekeWatch;
    if(watch){
      const defender=this.player(watch.id);
      if(!defender||this.elapsed-watch.at>2.2)carrier.dekeWatch=null;
      else if((carrier.x-defender.x)*dir>.75&&Math.hypot(carrier.x-defender.x,carrier.z-defender.z)>.95&&carrier.vx*dir>1.4){
        carrier.moraleUntil=this.elapsed+3;carrier.dekeCooldownUntil=this.elapsed+10;carrier.dekeWatch=null;
      }
    }
    if(carrier.dekeWatch||(carrier.dekeCooldownUntil||0)>this.elapsed||carrier.vx*dir<1.4)return;
    const defender=this.state.players.find(p=>p.team!==carrier.team&&!p.goalie&&p.stun<=0&&Math.hypot(p.x-carrier.x,p.z-carrier.z)<2.1&&(p.x-carrier.x)*dir>.1);
    if(defender)carrier.dekeWatch={id:defender.id,at:this.elapsed};
  }

  goaliePuckPrediction(p,dt) {
    const puck=this.state.puck,dir=this.state.attack[p.team],goalX=-dir*GOAL_X,depth=(puck.x-goalX)*dir;
    this.goaliePredictionCache||=new Map();
    if(puck.owner||depth<-.2||depth>19||hypot(puck.vx,puck.vz)<2||puck.vx*dir>0&&depth>4){this.goaliePredictionCache.delete(p.id);return null;}
    let cached=this.goaliePredictionCache.get(p.id);if(cached)cached.age+=dt;
    const changed=cached&&(puck.vx*cached.vx+puck.vz*cached.vz)<.85*hypot(puck.vx,puck.vz)*hypot(cached.vx,cached.vz);
    if(!cached||cached.age>=1/30||changed){
      const prediction=predictGoaliePuck(puck,{goalX,dir,rink:RINK,postCollision:(...args)=>this.postCollision(...args),netCollision:(...args)=>this.netCollision(...args),rinkCollision:(...args)=>this.rinkCollision(...args)},cached?.prediction);
      cached={prediction,age:0,vx:puck.vx,vz:puck.vz};this.goaliePredictionCache.set(p.id,cached);
    }
    return cached;
  }

  updateGoalieCoverage(p,dt){
    const active=p.action==='save'&&p.actionTimer>0||p.saveCaught,low=['butterfly','pad'].includes(p.saveType)||(p.saveCaught&&p.coverLow);
    const weight=active?(p.saveAnticipating?.48+.52*(p.goalieSaveCommit||0):1):0;
    const target=Math.max(low?weight:weight*.12,(p.goalieLateralHold||0)>0?GOALIE_LATERAL_REACH.lowTarget:0),rate=target>(p.goalieSaveDrop||0)?8:6.5;
    p.goalieSaveDrop=(p.goalieSaveDrop||0)+(target-(p.goalieSaveDrop||0))*(1-Math.exp(-rate*dt));
    p.goalieSaveDrop=Math.max(p.goalieSaveDrop,(p.goaliePostBlend||0)*.98);
  }

  updateGoalieReadiness(p,dt,visible=true){
    const puck=this.state.puck,carrier=this.player(puck.owner),dir=this.state.attack[p.team],goalX=-dir*GOAL_X,depth=(puck.x-goalX)*dir;
    const opponent=carrier&&carrier.team!==p.team&&!carrier.goalie;
    const frontal=depth>.3&&depth<22&&(Math.abs(puck.z)<depth*.9+1.5||(!this.state.shootout&&Math.abs(puck.z)<RINK.halfWidth));
    const proximity=clamp((22-depth)/15,0,1),shooting=opponent&&['windup','shoot','slapshot'].includes(carrier.action);
    const target=opponent&&frontal&&visible?(shooting?1:.28+.72*proximity):0;
    // Remember visible preparation briefly after release. A goalkeeper who saw
    // the carrier load the shot reacts sooner; an unseen free puck retains the
    // normal reaction window instead of gaining instant trajectory knowledge.
    p.goalieSet=(p.goalieSet||0)+(target-(p.goalieSet||0))*(1-Math.exp(-(target>0?8:2)*dt));
    const visibleShot=visible&&!puck.owner&&puck.vx*dir< -1&&depth>0&&depth<19&&this.shotAge>=(this.isComputerTeam(p.team)?this.difficulty.reaction:.18);
    const ready=Math.max(target,visibleShot?.85:0);
    p.goalieReady=(p.goalieReady||0)+(ready-(p.goalieReady||0))*(1-Math.exp(-(ready>(p.goalieReady||0)?10:4)*dt));
    p.goalieShotCue=Boolean(shooting&&frontal&&visible);
    return opponent&&frontal&&visible?carrier:null;
  }

  updateGoalie(p, dt) {
    const s = this.state, puck = s.puck, dir = s.attack[p.team];
    const goalX = -dir * GOAL_X;
    decayGoalieForm(p,dt);
    const formModifiers=goalieModifiers(p);
    const sight=goalieSight(p,puck,s.players,{ignoreId:puck.owner||this.lastShooter,elapsed:this.elapsed});
    p.goalieScreened=!sight.visible;p.goalieScreenedBy=sight.blockerId;p.goalieSightReason=sight.reason||null;
    p.goalieVisionRecover=sight.visible?Math.max(0,(p.goalieVisionRecover||0)-dt):.12;
    if(sight.visible){p.goalieLastSeen={x:puck.x,z:puck.z,y:puck.y};p.goalieLastSeenAt=this.elapsed;}
    p.goalieStickTimer=Math.max(0,(p.goalieStickTimer||0)-dt);
    updateGoalieLateralReach(p,{puck,carrier:this.player(puck.owner),visible:sight.visible&&p.goalieVisionRecover<=0,dt,goalX,dir});
    const approachingCarrier=this.updateGoalieReadiness(p,dt,sight.visible);
    if (puck.owner === p.id) {
      p.goalieIncoming=null;p.goalieSaveCommit=0;
      p.vx *= Math.exp(-7 * dt); p.vz *= Math.exp(-7 * dt);
      p.freezeRemaining=Math.max(0,(p.freezeRemaining??HOLD_SECONDS)-dt);
      const held=HOLD_SECONDS-p.freezeRemaining;
      const passing=this.pendingActions.get(p.id)?.type==='pass';
      s.goaliePossession={playerId:p.id,team:p.team,remaining:p.freezeRemaining,passing};
      if(p.actionTimer<=0&&!passing){p.saveType='hold';p.action='save';}
      if(!passing){
        if(p.freezeRemaining<1e-8||(p.coverRequested&&held>=COVER_MIN-1e-8)){
          this.freezeGoalie(p);return;
        }
        if(this.isComputerTeam(p.team)&&held>=1.3){
          const opponents=s.players.filter(q=>q.team!==p.team&&!q.goalie&&!this.isVaulting(q)&&!q.stun);
          const pressure=opponents.some(q=>hypot(q.x-p.x,q.z-p.z)<4.2);
          const close=opponents.some(q=>hypot(q.x-p.x,q.z-p.z)<2.5);
          const target=this.goalieOutlet(p,opponents);
          if(target&&!close&&(!pressure||(held>=1.8&&hypot(target.x-p.x,target.z-p.z)<8))){
            this.executePass(p,target.id);
          }
        }
      }
      this.updateGoalieCoverage(p,dt);
      return;
    }
    const towardGoal = puck.vx * dir < -1;
    const depth=(puck.x-goalX)*dir,behind=depth<.25;
    // Project a short board rebound rather than following the old puck side
    // until it has already crossed the crease. This never changes the puck.
    const reflect=(value,bound)=>value>bound?2*bound-value:value< -bound?-2*bound-value:value;
    const nearSide=depth<(p.goaliePostBlend>.3?GOALIE_POST_PLAY.exitDepth:GOALIE_POST_PLAY.engageDepth)&&Math.abs(puck.z)>GOAL_WIDTH+.18&&(Math.abs(puck.z)<4.5||(!s.shootout&&sight.visible));
    // A post shoulder check steers the body toward the emerging carrier. The
    // old frontal last-seen point could keep it facing the abandoned post,
    // so the carrier never re-entered the eye line. Check body occlusion even
    // during this scan; shot prediction still requires ordinary frontal sight.
    const postScan=(behind||nearSide)&&sight.reason==='outside-view'&&goalieSight({...p,heading:Math.atan2(puck.z-p.z,puck.x-p.x)},puck,s.players,{ignoreId:puck.owner||this.lastShooter,elapsed:this.elapsed}).visible;
    const tracking=sight.visible||postScan,seen=tracking?puck:(p.goalieLastSeen||{x:p.x+dir*3,z:p.z,y:.1});
    const lookX=reflect(seen.x+(tracking?puck.vx*.12:0),RINK.halfLength-PUCK_R),lookZ=reflect(seen.z+(tracking?puck.vz*.12:0),RINK.halfWidth-PUCK_R);
    p.lookTarget={x:seen.x,y:seen.y,z:seen.z};
    const prediction=this.goaliePuckPrediction(p,dt),baseReaction=this.isComputerTeam(p.team)?clamp(this.difficulty.reaction,.18,.25):.18;
    const read=this.options.goalieReadUncertainty===false||!this.shotTeam?{z:0,y:0}:goalieReadError(p,this.shotContext,this.shotAge);
    // A visible wind-up helps the goalie prepare, but does not reveal the
    // exact trajectory immediately in a one-on-one breakaway.
    const reaction=clamp((s.shootout?Math.max(.15,baseReaction-.02*(p.goalieSet||0)):Math.max(.075,baseReaction-.10*(p.goalieSet||0)))+formModifiers.reactionSeconds,s.shootout?.15:.075,.33);
    let incoming=null;
    const canReadShot=sight.visible&&p.goalieVisionRecover<=0;
    if(canReadShot&&prediction?.prediction.goal&&prediction.prediction.goal.time>prediction.age&&this.shotAge>=reaction){
      const approach=goaliePuckAtDepth(prediction.prediction,Math.min(1.2,Math.max(.05,depth-.03)),goalX,dir,prediction.age);
      if(approach){
        const angle=Math.atan2(Math.abs(approach.vz),Math.max(.1,Math.abs(approach.vx))),guardDepth=clamp(1.2-.8*Math.sin(angle),.35,1.2);
        // Once the puck crosses the guard plane, hold that plane instead of
        // chasing it toward/through the goal line in the final few milliseconds.
        const intercept=goaliePuckAtDepth(prediction.prediction,guardDepth,goalX,dir,prediction.age)||
          (depth<guardDepth?{x:goalX+dir*guardDepth,z:prediction.prediction.goal.z+approach.vz/approach.vx*dir*(guardDepth+PUCK_R),y:approach.y,vx:approach.vx,vz:approach.vz,time:0}:null);
        if(intercept)incoming={...intercept,z:intercept.z+read.z,y:Math.max(.08,intercept.y+read.y),guardDepth,angle,timeToImpact:Math.max(0,intercept.time-.035),goal:prediction.prediction.goal};
      }
    }
    p.goalieIncoming=incoming?{x:incoming.x,z:incoming.z,y:incoming.y,time:incoming.timeToImpact,angle:incoming.angle}:null;
    // A situational reflex affects only acceleration after a visible shot has
    // actually been read. It cannot predict a screened puck or guarantee a save.
    const reflexThreat=!!incoming&&canReadShot&&!puck.owner&&this.shotTeam&&this.shotTeam!==p.team&&
      hypot(puck.vx,puck.vz)>=18&&incoming.timeToImpact>0&&incoming.timeToImpact<.6&&Math.abs(incoming.z-p.z)>.12;
    if(reflexThreat)this.situationalSkills.activate(p,'goalie_reflex',this.elapsed);
    else this.situationalSkills.end(p,'goalie_reflex');
    p.goalieSaveCommit=incoming?clamp(((incoming.y<.43?.55:.42)-incoming.timeToImpact)/.25,0,1):0;
    const previousSide=p.goaliePostSide||Math.sign(p.z)||Math.sign(puck.z)||1;
    // The existing post controller follows behind-net movement using the
    // head/shoulder check; frontal shot vision still uses the eye-line test.
    // A fast shot can travel past the far post during the look-ahead
    // window. Keep the near shoulder on the visible side until the read.
    const flank=tracking&&!behind&&!s.shootout?flankGuard(depth,puck.z,approachingCarrier?-dir*puck.vx:0):null;
    const postLookZ=behind?reflect(puck.z+puck.vz*.12,RINK.halfWidth-PUCK_R):flank&&!puck.owner?seen.z:lookZ;
    const side=Math.abs(postLookZ)>.24?Math.sign(postLookZ):previousSide;
    const sealing=nearSide&&flank?.mix>.8&&Math.abs(puck.z)>2.25*depth;
    const postThreat=behind||nearSide&&(!incoming||sealing);
    p.goaliePostSide=postThreat?side:previousSide;
    // Retract a long planted pad before changing into the asymmetric RVH
    // support. Existing post play keeps its normal blend and hysteresis.
    const postBlendThreat=postThreat&&((p.goaliePostBlend||0)>0||Math.abs(p.goalieLateralReach||0)<=GOALIE_LATERAL_REACH.postEntryReach);
    p.goaliePostBlend=clamp((p.goaliePostBlend||0)+(Number(postBlendThreat)-(p.goaliePostBlend||0))*(1-Math.exp(-GOALIE_POST_PLAY.blendRate*dt)),0,1);
    if(!postThreat&&p.goaliePostBlend<.001)p.goaliePostBlend=0;
    p.goalieThreat=behind?'behind-net':nearSide?'near-post':'slot';
    let tz = clamp(seen.z * .21, -1, 1);
    if (towardGoal && !puck.owner) {
      const arrival = (goalX - puck.x) / puck.vx;
      if (canReadShot&&arrival > 0 && arrival < .65 && this.shotAge>=reaction) tz = clamp(puck.z + puck.vz * arrival + read.z, -GOAL_WIDTH+.1, GOAL_WIDTH-.1);
    }
    const close = clamp((18 - Math.abs(puck.x - goalX)) / 18, 0, 1);
    let tx = goalX + dir * (.7 + .7 * close);
    if(approachingCarrier){
      // Challenge a distant carrier, then retreat as he closes. Track the
      // bisector of the shooting angle rather than a fixed fraction of rink Z.
      const challenge=.80+.85*clamp((depth-2)/8,0,1);
      tx=goalX+dir*challenge;tz=clamp(puck.z*challenge/Math.max(challenge+.35,depth),-GOAL_WIDTH+.13,GOAL_WIDTH-.13);
    }
    if(incoming){tx=incoming.x;tz=clamp(incoming.z,-GOAL_WIDTH+.10,GOAL_WIDTH-.10);}
    if(flank&&(approachingCarrier||(!puck.owner&&towardGoal&&this.shotTeam&&this.shotTeam!==p.team))){
      // After a read, adjust to the actual ray at this shallower depth.
      // Keep tracking bounded by the same leg speed and acceleration.
      const offset=incoming?incoming.z+(flank.depth-incoming.guardDepth)*dir*incoming.vz/incoming.vx:flank.z;
      const goalSide=clamp(offset,-GOAL_WIDTH+.1,GOAL_WIDTH-.1);
      tx+=(goalX+dir*flank.depth-tx)*flank.mix;
      tz+=(goalSide-tz)*flank.mix;
    }
    if(postThreat){tx=goalX+dir*GOALIE_POST_PLAY.depth;tz=side*(GOAL_WIDTH-GOALIE_POST_PLAY.centerInset);}
    p.goaliePostTarget=postThreat?{x:tx,z:tz}:null;
    const toPost=hypot(tx-p.x,tz-p.z);
    p.goaliePostTransition=postThreat&&toPost>.20;
    p.goaliePostSeal=postThreat&&p.goaliePostBlend>.55&&toPost<.20;
    const baseMaxStep=4.3*(this.isComputerTeam(p.team)?this.difficulty.speed:1);
    const maxStep=postThreat?Math.min(baseMaxStep,baseMaxStep*formModifiers.movementScale):(p.goalieLateralHold>0&&puck.owner?Math.min(2.8,baseMaxStep*formModifiers.movementScale):baseMaxStep*formModifiers.movementScale);
    let desiredVX=(tx-p.x)*(postThreat?9:6),desiredVZ=(tz-p.z)*(postThreat?10:7);
    const desiredSpeed=hypot(desiredVX,desiredVZ);if(desiredSpeed>maxStep){desiredVX*=maxStep/desiredSpeed;desiredVZ*=maxStep/desiredSpeed;}
    const reflex=this.situationalSkills.strength(p,'goalie_reflex',this.elapsed);
    const dvx=desiredVX-p.vx,dvz=desiredVZ-p.vz,deltaV=hypot(dvx,dvz),acceleration=18*(1+SKILL_DEFINITIONS.goalie_reflex.maximum*reflex)*dt;
    const change=Math.min(1,acceleration/Math.max(.001,deltaV));p.vx+=dvx*change;p.vz+=dvz*change;
    // A movement target can change quickly after a bank. Brake within the
    // crease; momentum must not carry the goalkeeper through his own line.
    if(dt>0)p.vx=dir*Math.max(p.vx*dir,-Math.max(0,((p.x-goalX)*dir-.22)/dt));
    // The torso stays open to the ice while the head tracks behind the net.
    // Turning the whole body 180 degrees exposed the near post to a wraparound.
    const base=dir===1?0:Math.PI,current=Math.atan2(Math.sin(p.heading-base),Math.cos(p.heading-base));
    const focus=flank&&!puck.owner&&!incoming?seen:{x:lookX,z:lookZ};
    const desired=clamp(incoming?Math.atan2(-dir*incoming.vz,-dir*incoming.vx):Math.atan2(dir*(focus.z-p.z),Math.max(.2,dir*(focus.x-p.x))),-(postThreat?GOALIE_POST_PLAY.postFacing:GOALIE_POST_PLAY.facingLimit),postThreat?GOALIE_POST_PLAY.postFacing:GOALIE_POST_PLAY.facingLimit);
    p.heading=base+clamp(current+clamp(desired-current,-GOALIE_POST_PLAY.turnRate*dt,GOALIE_POST_PLAY.turnRate*dt),-GOALIE_POST_PLAY.facingLimit,GOALIE_POST_PLAY.facingLimit);
    const postDX=goalX-p.x,postDZ=side*POST_Z-p.z;
    p.goaliePostLocalSide=Math.sign(postDX*Math.sin(p.heading)-postDZ*Math.cos(p.heading))||-dir*side;
    if(incoming&&incoming.timeToImpact<.7&&p.actionTimer<.2){
      this.setGoalieSave(p,{x:incoming.x,y:incoming.y,z:incoming.z},true);
    }else if (canReadShot&&!incoming&&towardGoal && depth>0 && Math.abs(puck.x - goalX) < 13 && !puck.owner && p.actionTimer<.2&&this.shotAge>=reaction) {
      const arrival=Math.max(0,Math.min(.6,(p.x-puck.x)/(puck.vx||1)));
      const target={x:p.x,y:Math.max(.085,puck.y+puck.vy*arrival-4.905*arrival*arrival+read.y),z:puck.z+puck.vz*arrival+read.z};
      this.setGoalieSave(p,target,true);
    }
    this.updateGoalieCoverage(p,dt);
  }

  setGoalieSave(p,target,anticipating=false,caught=false) {
    const dir=this.state.attack[p.team],lateral=(target.x-p.x)*Math.sin(p.heading)-(target.z-p.z)*Math.cos(p.heading);
    p.saveSide=Math.sign(target.z-p.z)||-dir;p.saveHeight=target.y;p.saveTarget={...target};
    const catcherSide=getGrip(p).catcherHand==='L'?1:-1;
    p.saveType=target.y<.43?(Math.abs(lateral)<.25?'butterfly':'pad'):(lateral*catcherSide>0?'glove':'blocker');
    if(!anticipating&&p.keeper68?.part71===9)p.saveType='glove';
    if(!anticipating&&p.keeper68?.part71===18)p.saveType='blocker';
    if(!anticipating&&target.y>=.43&&p.keeper68?.part71&&![9,18].includes(p.keeper68.part71))
      p.saveType=p.keeper68.part71===3?'mask':p.keeper68.part71===2?'chest':'body';
    if(p.ir40&&p.action!=="save")choose40(p,this.elapsed);
    p.saveAnticipating=anticipating;p.saveCaught=caught;
    const already=p.action==='save'?Math.min(.18,Math.max(0,p.actionDuration-p.actionTimer)):0;
    p.action='save';p.actionDuration=anticipating?.42:.65;p.actionTimer=p.actionDuration-already;
    p.actionContact=0;p.actionReleased=!anticipating;
  }

  // A very close shot may cross the line before the normal reaction delay.
  // Finish the keeper's delayed response visually during the goal stoppage;
  // it cannot affect a puck that has already scored.
  prepareGoalieGoalReaction(scoringTeam){
    this.goalieGoalReaction=null;
    const goalie=this.state.players.find(p=>p.goalie&&p.team!==scoringTeam);
    const shot=this.shotContext;
    if(!goalie||goalie.stun>0||goalie.action==='save'||this.state.puck.owner||
       this.shotTeam!==scoringTeam||shot?.team!==scoringTeam||
       this.elapsed-(shot.lastDeflection?.at??shot.releasedAt)>.8||
       !goalie.goalieLastSeen||!Number.isFinite(goalie.goalieLastSeenAt)||this.elapsed-goalie.goalieLastSeenAt>.20)return;
    const modifiers=goalieModifiers(goalie),base=this.isComputerTeam(goalie.team)?clamp(this.difficulty.reaction,.18,.25):.18;
    const delay=clamp((this.state.shootout?Math.max(.15,base-.02*(goalie.goalieSet||0)):Math.max(.075,base-.10*(goalie.goalieSet||0)))+modifiers.reactionSeconds,this.state.shootout?.15:.075,.33);
    this.goalieGoalReaction={goalieId:goalie.id,at:this.elapsed+Math.max(0,delay-this.shotAge),target:{...goalie.goalieLastSeen}};
  }

  updateGoalieGoalReaction(){
    const pending=this.goalieGoalReaction;
    if(!pending||this.elapsed<pending.at)return;
    this.goalieGoalReaction=null;
    const goalie=this.player(pending.goalieId);
    if(!goalie||!this.state.players.includes(goalie)||goalie.stun>0||goalie.action==='save')return;
    goalie.goalieIncoming=null;
    this.setGoalieSave(goalie,pending.target,false,false);
  }

  goalieOutlet(p,opponents){
    const s=this.state;
    const blockers=opponents??s.players.filter(q=>q.team!==p.team&&!q.goalie&&!this.isVaulting(q)&&!q.stun);
    let best=null,score=-Infinity;
    for(const q of s.players){
      if(q.team!==p.team||q.goalie||q.stun>=.2||q.lineChangeId||this.isVaulting(q)||!this.passTargetAllowed(p,q))continue;
      const value=outletScore(p,q,blockers,s.attack[p.team]);
      if(value>score){best=q;score=value;}
    }
    return best;
  }

  freezeGoalie(p) {
    const s=this.state;
    if(s.phase!=='playing'||s.puck.owner!==p.id||this.pendingActions.get(p.id)?.type==='pass')return false;
    if(s.delayedPenalty){
      if(s.delayedPenalty.team===p.team)this.finishDelayedPenalty();
      else if(!this.executePass(p))this.releasePossession(p,s.attack[p.team]*5,2);
      return true;
    }
    this.cancelAllActions();
    s.goaliePossession=null;p.freezeRemaining=0;p.coverRequested=false;
    // Leave the actual save on screen after the whistle. No live puck or input.
    s.phase='goalieStop';s.phaseTimer=WHISTLE_PAUSE;
    this.faceoffPoint={x:-s.attack[p.team]*RINK.endFaceoffX,z:Math.sign(p.z||1)*RINK.faceoffZ};
    p.action='save';p.saveType='hold';p.actionTimer=p.actionDuration=WHISTLE_PAUSE;
    p.vx=p.vz=0;s.puck.vx=s.puck.vy=s.puck.vz=0;
    this.emit('freeze','Вратарь накрыл шайбу',p.team);
    return true;
  }

  switchPlayer() {
    const s = this.state;
    if(s.goaliePossession?.team===s.playerTeam)return;
    if (s.phase === 'finished') return;
    const teammates = s.players.filter(p => p.team === s.playerTeam && !p.goalie && p.stun < .3 && !this.isVaulting(p) && !p.lineChangeId);
    if (!teammates.length) return;
    const owner = this.player(s.puck.owner);
    let next;
    if (teammates.includes(owner) && owner.id !== s.controlledId) next = owner;
    else {
      const candidates = teammates.filter(p => p.id !== s.controlledId);
      candidates.sort((a, b) => this.distanceToPuck(a) - this.distanceToPuck(b));
      next = candidates[0] || teammates[0];
    }
    this.cancelAction(s.controlledId);
    s.controlledId = next.id;
    this.charge = 0;
  }

  shoot(power = .5, aimZ = 0, type = 'shoot', shotTiming = null) {
    if (this.state.paused || this.state.phase !== 'playing') return false;
    const p = this.player(this.state.controlledId);
    return this.executeShot(p, power, aimZ, false, type, null, shotTiming);
  }

  oneHandDeke() {
    const s=this.state,p=this.player(s.controlledId);
    if(!p||p.goalie||p.stun>0||this.isVaulting(p)||s.puck.owner!==p.id||p.dekeRecovery||
       this.shotHold?.id===p.id||this.pendingActions.has(p.id)||
       (p.actionTimer>0&&!['idle','skate','glide'].includes(p.action))||
       (s.shootout&&(s.shootout.phase!=='active'||s.shootout.shotReleased)))return false;
    const started=this.beginAction(p,'deke',{},true);
    if(started)p.dekeStartShift=clamp(Number.isFinite(p.stickShift)?p.stickShift:0,-.25,.84);
    return started;
  }

  executeShot(p, power, aimZ, ai = false, type = null, shotPlan = null, shotTiming = null) {
    if(this.state.shootout&&(this.state.shootout.phase!=='active'||this.state.shootout.shotReleased))return false;
    if (!p || p.goalie || p.stun > 0 || this.isVaulting(p) || this.state.puck.owner !== p.id || this.pendingActions.has(p.id) || p.dekeRecovery) return false;
    type ||= ai && power > .78 ? 'slapshot' : 'shoot';
    const prepared=type==='slapshot'&&p.action==='windup'&&shotTiming?.grade==='good'&&hypot(p.vx,p.vz)<1.3;
    const rebound=Number.isFinite(p.skillReboundUntil)&&this.elapsed<=p.skillReboundUntil;
    const backhand=type==='shoot'&&!shotPlan&&(p.stickShift||0)>.72;
    const timelyBackhand=backhand&&Number.isFinite(p.skillBackhandUntil)&&this.elapsed<=p.skillBackhandUntil;
    p.shotType = type === 'slapshot' ? 'slap' : 'wrist';
    p.shotVariant = shotPlan?.variant || (backhand?'backhand':gameplayShotMotion(p,type));
    p.shotPlanId = shotPlan?.id || null;
    p.shotCharge = clamp(power,.1,1);
    const dir = this.state.attack[p.team], requested = clamp(Number(aimZ)||0,-1,1);
    const targetZ = (shotPlan ? requested : Math.abs(requested)>.08 ? requested : p.z>=0?-.62:.62)*(GOAL_WIDTH-PUCK_R-.04);
    p.actionAimHeading = Math.atan2(targetZ-p.z,dir*(GOAL_X+.25)-p.x);
    if(!backhand&&!p.motion33)p.heading = p.actionAimHeading;
    const started=this.beginAction(p,type,{power,aimZ,ai,shotPlan,shotTiming},!ai && p.id===this.state.controlledId);
    if(started&&ai&&rebound&&!shotPlan)planReboundPocket(this.state,p,blade40,GOAL_X);
    if(started&&shotPlan?.quick&&type==='shoot')p.actionContact=.08;
    if(started&&prepared&&this.situationalSkills.activate(p,'prepared_slap',this.elapsed)){
      const level=this.situationalSkills.consume(p,'prepared_slap',this.elapsed);
      this.pendingActions.get(p.id).payload.skillShotSpeed=SKILL_DEFINITIONS.prepared_slap.maximum*level;
      this.pendingActions.get(p.id).payload.skillShotAccuracy=SKILL_DEFINITIONS.prepared_slap.accuracyMaximum*level;
    }
    let contactBonus=0;
    if(started&&rebound&&this.situationalSkills.activate(p,'rebound_shot',this.elapsed)){
      const level=this.situationalSkills.consume(p,'rebound_shot',this.elapsed);
      contactBonus=Math.max(contactBonus,SKILL_DEFINITIONS.rebound_shot.maximum*level);
    }
    if(started&&timelyBackhand&&this.situationalSkills.activate(p,'backhand',this.elapsed)){
      const level=this.situationalSkills.consume(p,'backhand',this.elapsed);
      contactBonus=Math.max(contactBonus,SKILL_DEFINITIONS.backhand.maximum*level);
      this.pendingActions.get(p.id).payload.skillShotAccuracy=SKILL_DEFINITIONS.backhand.accuracyMaximum*level;
      this.pendingActions.get(p.id).payload.skillShotSpeed=SKILL_DEFINITIONS.backhand.speedMaximum*level;
    }
    if(started){p.actionContact*=1-contactBonus;p.skillReboundUntil=0;p.skillBackhandUntil=0;}
    return started;
  }

  releaseShot(p, power, aimZ, ai = false, type = 'shoot', shotPlan = null, shotTiming = null, skillShotSpeed = 0, direct = false, skillShotAccuracy = 0) {
    const s = this.state, puck = s.puck;
    if (!p || p.stun > 0 || this.isVaulting(p) || (direct?puck.owner!==null:puck.owner!==p.id) || p.goalie) return false;
    power = clamp(power, .1, 1);
    const dir = s.attack[p.team];
    const goalX = dir * (GOAL_X + .25);
    const distance = hypot(goalX - p.x, p.z);
    // Slightly off-centre default aim makes a quick shot useful without precise aiming.
    const requested = clamp(aimZ, -1, 1);
    const defaultSide = p.z >= 0 ? -.62 : .62;
    const baseAim = shotPlan ? requested : Math.abs(requested) > .08 ? requested : defaultSide;
    const receptionError=ai&&(p.quickShotUntil||0)>this.elapsed?(1-(p.receiveQuality??1))*.35:0;
    const moraleScale=(p.moraleUntil||0)>this.elapsed?1-(.05+.07*playerSkill(p,'deke')):1;
    const hot=ai?hotZoneState(p,s,this.elapsed,GOAL_X):null;
    const goalie=s.players.find(q=>q.goalie&&q.team!==p.team&&Math.abs(q.x-dir*GOAL_X)<5);
    const gazeScale=gazeAccuracyScale(p,goalie?.x??dir*GOAL_X,goalie?.z??0);
    const accuracyBonus=Math.max(1-moraleScale,hot?.active?.04*hot.factor:0,clamp(skillShotAccuracy,0,SHOT_PERK_LIMITS.accuracy));
    // Overcharging makes direction harder to control as well as raising the
    // puck; otherwise very close shots cannot miss when lift is speed-limited.
    const overchargeSpread=shotTiming?.grade==='over'?SHOT_FLIGHT_TUNING.overchargeSpread:1;
    const error = ((shotTiming ? shotTiming.accuracy : ai ? this.difficulty.accuracy : .10)+receptionError)*(1-accuracyBonus)*gazeScale*overchargeSpread+(s.shootout?.targetPractice ? .22 : 0);
    const tz = baseAim * (GOAL_WIDTH-PUCK_R-.04) + (this.random() - .5) * error * Math.max(1, distance / 12);
    const origin=direct?{...puck}:shotPlan||shotTiming||p.motion33?stickContactWorld(p,{release:true}):puck;
    const [nx, nz] = normalize(goalX - origin.x, tz - origin.z);
    const speed = (type === 'slapshot' ? 29 + power * 14 : 22 + power * 12)*(1+clamp(skillShotSpeed,0,SHOT_PERK_LIMITS.speed));
    const travel = Math.max(.07, shotTiming ? Math.abs((dir*GOAL_X-origin.x)/(nx*speed+p.vx*.12||dir*.01)) : (shotPlan?hypot(dir*GOAL_X-origin.x,tz-origin.z):distance) / speed);
    // Vary target height continuously; an overcharged shot can miss high
    // rather than every attempt being clipped into the crossbar.
    const targetHeight = shotPlan ? shotPlan.height+(s.shootout?.targetPractice?(this.random()-.5)*error*.65:0) : chooseShotHeight({power,timing:shotTiming,random:()=>this.random()});
    const maximumLift=shotPlan?(s.shootout?.targetPractice?12:SHOT_FLIGHT_TUNING.plannedMaxLift):shotTiming?.grade==='over'?SHOT_FLIGHT_TUNING.maxOverLift:SHOT_FLIGHT_TUNING.maxLift;
    const vy = clamp((targetHeight - (shotPlan||shotTiming?origin.y:.09) + 4.905 * travel * travel) / travel, .3, maximumLift);
    puck.owner = null;
    this.situationalSkills.endControl(p);
    if(!direct)Object.assign(puck,stickContactWorld(p,{release:true}));
    puck.vx = nx * speed + p.vx * .12;
    puck.vz = shotTiming?(tz-origin.z)/travel:nz * speed + p.vz * .12;
    puck.vy = vy;
    p.cooldown = Math.max(p.cooldown, .35);
    // A backhand releases across the held body orientation. Keep the same
    // facing policy used when executeShot selected this action.
    if(!p.motion33&&(type!=='shoot'||p.shotVariant!=='backhand'))p.heading = Math.atan2(nz, nx);
    this.lastTouch = p.id;
    this.lastShooter = p.id;
    this.shotTeam = p.team;
    this.shotAge = 0;
    this.shotContext={id:++this.shotSequence,team:p.team,distance:hypot(dir*GOAL_X-puck.x,puck.z),releasedAt:this.elapsed,lateralSpeed:p.vz,gazeScale,seed:this.options.seed??51017};
    this.goalieShotStats.begin({shotId:this.shotContext.id,team:p.team,shooterId:p.id,origin:{x:puck.x,y:puck.y,z:puck.z},velocity:{x:puck.vx,y:puck.vy,z:puck.vz},speed:hypot(puck.vx,puck.vz,puck.vy),type:p.shotVariant==='backhand'?'backhand':type,releasedAt:this.elapsed,period:s.period,timeLeft:s.timeLeft});
    this.shotContext.tipPlayerId=selectTipAttempt(p,puck,s.players.filter(q=>!this.isVaulting(q)),dir*GOAL_X,()=>this.random());
    this.tipContact=null;
    p.skillLastOwnShotId=this.shotContext.id;p.skillLastOwnShotAt=this.elapsed;
    this.markIcing(p, puck.vx);
    this.receptionTeam = null;
    this.passContext = null;
    this.receiveLock = .15;
    s.shots[p.team]++;
    if(s.shootout?.targetPractice){
      const practice=s.shootout,id=Number.isInteger(shotPlan?.targetId)&&practice.targetStats[shotPlan.targetId]?shotPlan.targetId:null;practice.totalShots++;if(id!==null)practice.targetStats[id].shots++;practice.currentShot={aimId:id,hitId:null,impact:null,grade:shotTiming?.grade||null,recorded:false};practice.trajectory=[];recordPuckPoint(practice,puck);
    }
    if(shotTiming)s.shotFeedback={grade:shotTiming.grade,remaining:1.1};
    this.emit('shot', type === 'slapshot' ? 'Щелчок!' : 'Кистевой бросок', p.team,p.shotVariant==='backhand'?'backhand':type);
    return true;
  }

  pass(aimX=0,aimZ=0) {
    if (this.state.paused || this.state.phase !== 'playing') return false;
    const p=this.player(this.state.controlledId);
    const x=Number(aimX)||0,z=Number(aimZ)||0,directed=hypot(x,z)>.12;
    const target=p&&directed?this.choosePassTarget(p,null,{x,z}):null;
    if(p?.goalie&&this.state.puck.owner===p.id){
      const outlet=target||this.goalieOutlet(p);
      const started=this.executePass(p,outlet?.id||null);
      if(started)p.coverRequested=false;
      return started;
    }
    if(directed&&!target)return false;
    if(p&&!this.state.puck.owner&&this.beginOneTouch(p,'pass',0,target?.id||null))return true;
    const deceptive=this.canUseHiddenPass(p);
    const windupPass=p?.action==='windup';
    if(this.shotHold?.id===p?.id){this.cancelAction(p.id);this.requireShotRelease=true;}
    return this.executePass(p,target?.id||null,{deceptive,windupPass});
  }

  // An actual aimed pass to an ice/board location, not an invisible receiver.
  // The ordinary action contact releases initial conditions exactly once;
  // updatePuck remains the sole free-puck integrator and board responder.
  passToPoint(point,{playerId=this.state.controlledId,speed=16,release=false}={}) {
    const s=this.state,p=this.player(playerId),puck=s.puck;
    if(!point||![point.x,point.z].every(Number.isFinite)||Math.abs(point.x)>RINK.halfLength||Math.abs(point.z)>RINK.halfWidth||!p||!s.players.includes(p)||p.goalie||p.stun>0||this.isVaulting(p)||puck.owner!==p.id||s.phase!=='playing'||s.paused)return false;
    speed=clamp(Number(speed)||16,8,24);
    if(!release){if(this.pendingActions.has(p.id)||p.dekeRecovery)return false;p.actionAimHeading=Math.atan2(point.z-p.z,point.x-p.x);p.shotVariant=(p.stickShift||0)>.72?'backhand':null;return this.beginAction(p,'pass',{pointTarget:{x:point.x,z:point.z},pointSpeed:speed},p.id===s.controlledId);}
    const origin=stickContactWorld(p,{release:true}),[nx,nz]=normalize(point.x-origin.x,point.z-origin.z);if(!nx&&!nz)return false;
    this.goalieShotStats.clearActive();this.situationalSkills.endControl(p);Object.assign(puck,origin,{owner:null,vx:nx*speed,vz:nz*speed,vy:.2});
    this.lastTouch=p.id;this.lastShooter=p.id;this.shotTeam=null;this.shotContext=null;this.receptionTeam=p.team;this.passContext={team:p.team,passerId:p.id,targetId:null,releasedAt:this.elapsed,fromZ:origin.z,point:{...point}};this.receiveLock=.12;this.shotAge=0;p.cooldown=Math.max(p.cooldown,.25);this.markIcing(p,puck.vx);this.emit('pass','Передача в точку',p.team);return true;
  }

  canUseHiddenPass(p){
    if(!p||p.action!=='windup'||this.state.puck.owner!==p.id||!p.skillWindupId||!Number.isFinite(p.skillWindupAt))return false;
    const origin=stickContactWorld(p),aim=p.actionAimHeading??p.heading;
    const projected={...origin,owner:null,vx:Math.cos(aim)*36,vz:Math.sin(aim)*36};
    return this.state.players.some(q=>q.team!==p.team&&!q.goalie&&q.stun<=0&&!this.isVaulting(q)&&q.action==='block'&&q.actionTimer>0&&Number.isFinite(q.blockStartedAt)&&q.blockStartedAt>=p.skillWindupAt&&this.elapsed-q.blockStartedAt<=.6&&!!shotBlockOpportunity(q,projected,p.team,{leadTime:.25,allowAnySkater:true}));
  }

  beginOneTouch(p,type,aimZ=0,preferredTargetId=null){
    const s=this.state,puck=s.puck,pass=this.passContext;
    if(!p||p.goalie||p.stun>0||puck.owner||!pass||pass.team!==p.team||pass.targetId!==p.id||this.elapsed-pass.releasedAt>1.5||!['pass','shoot'].includes(type)||this.pendingActions.has(p.id)||puck.y>.28)return false;
    const target=type==='pass'?this.choosePassTarget(p,preferredTargetId):null;
    if(type==='pass'&&!target)return false;
    const aim=type==='pass'?Math.atan2(target.z-p.z,target.x-p.x):Math.atan2(clamp(aimZ,-1,1)*(GOAL_WIDTH-PUCK_R-.04)-p.z,s.attack[p.team]*GOAL_X-p.x);
    const timing=ACTION_TIMING[type],probe={...p,action:type,shotVariant:null,actionDuration:timing.duration,actionTimer:timing.duration,actionContact:timing.release,actionAimHeading:aim};
    const blade=stickContactWorld(probe,{release:true}),dx=blade.x-puck.x,dz=blade.z-puck.z,speed2=puck.vx*puck.vx+puck.vz*puck.vz;
    if(speed2<25)return false;
    const time=(dx*puck.vx+dz*puck.vz)/speed2,miss=hypot(dx-puck.vx*time,dz-puck.vz*time);
    if(time<.025||Math.abs(time-timing.release)>.055||miss>.22)return false;
    p.actionAimHeading=aim;p.shotVariant=null;
    return this.beginAction(p,type,{oneTouch:true,aimZ:clamp(aimZ,-1,1),targetId:target?.id||null},p.id===s.controlledId);
  }

  tryOneTouch(oldX,oldZ){
    const s=this.state,puck=s.puck;
    if(puck.owner||puck.y>.28)return false;
    const dx=puck.x-oldX,dz=puck.z-oldZ,length2=dx*dx+dz*dz;
    for(const [id,pending] of this.pendingActions){
      if(!pending.payload.oneTouch)continue;
      const p=this.player(id);if(!p||p.stun>0||!s.players.includes(p)||this.isVaulting(p))continue;
      const elapsed=p.actionDuration-p.actionTimer;if(Math.abs(elapsed-p.actionContact)>.055)continue;
      const blade=stickContactWorld(p,{release:true});
      const t=length2>1e-10?clamp(((blade.x-oldX)*dx+(blade.z-oldZ)*dz)/length2,0,1):0;
      const hitX=oldX+dx*t,hitZ=oldZ+dz*t;if(hypot(blade.x-hitX,blade.z-hitZ)>.18)continue;
      if(pending.type==='pass'&&!s.players.some(q=>q.id===pending.payload.targetId&&q.team===p.team&&!this.isVaulting(q)))continue;
      puck.x=hitX;puck.z=hitZ;this.pendingActions.delete(id);p.actionReleased=true;
      if(pending.type==='pass'){
        const active=this.situationalSkills.activate(p,'touch_pass',this.elapsed),level=active?this.situationalSkills.consume(p,'touch_pass',this.elapsed):0;
        return this.releasePass(p,pending.payload.targetId,true,{direct:true,touchLevel:level});
      }
      const active=this.situationalSkills.activate(p,'one_timer',this.elapsed),level=active?this.situationalSkills.consume(p,'one_timer',this.elapsed):0;
      return this.releaseShot(p,.7,pending.payload.aimZ,p.id!==s.controlledId,'shoot',null,null,SKILL_DEFINITIONS.one_timer.maximum*level,true,SKILL_DEFINITIONS.one_timer.accuracyMaximum*level);
    }
    return false;
  }

  executePass(p,preferredTargetId=null,{deceptive=false,windupPass=false}={}) {
    const s = this.state, puck = s.puck;
    if (!p || p.stun > 0 || this.isVaulting(p) || puck.owner !== p.id || this.pendingActions.has(p.id) || p.dekeRecovery) return false;
    windupPass ||= p.action==='windup';
    deceptive ||= this.canUseHiddenPass(p);
    const target=this.choosePassTarget(p,preferredTargetId);
    if(!target)return false;
    p.actionAimHeading = Math.atan2(target.z-p.z,target.x-p.x);
    if(!p.motion33||p.goalie)p.heading=p.actionAimHeading;
    p.shotVariant=(p.stickShift||0)>.72?'backhand':null;
    const started=this.beginAction(p,'pass',{targetId:target.id,tactical:Boolean(preferredTargetId),windupPass},p.id===s.controlledId);
    if(started&&deceptive&&this.situationalSkills.activate(p,'hidden_pass',this.elapsed)){
      const level=this.situationalSkills.consume(p,'hidden_pass',this.elapsed);
      p.actionContact*=1-SKILL_DEFINITIONS.hidden_pass.maximum*level;
      this.pendingActions.get(p.id).payload.skillPassAccuracy=SKILL_DEFINITIONS.hidden_pass.accuracyMaximum*level;
    }
    return started;
  }

  passTargetAllowed(p,target){
    // Human commands remain governed by the ordinary offside whistle. AI
    // decisions should not deliberately select an already illegal receiver.
    if(!this.isComputerTeam(p.team)&&p.id===this.state.controlledId)return true;
    return isAIPassTargetOnside({passer:p,target,puck:this.state.puck,attack:this.state.attack,blueLineX:RINK.blueLineX});
  }

  choosePassTarget(p,preferredTargetId=null,direction=null){
    const s=this.state,dir = s.attack[p.team];
    const teammates = s.players.filter(q => q.team === p.team && !q.goalie && q.id !== p.id && q.stun < .2 && !this.isVaulting(q) && !q.lineChangeId && this.passTargetAllowed(p,q));
    if (!teammates.length) return false;
    if(direction&&!preferredTargetId){
      const [ax,az]=normalize(direction.x,direction.z);
      const aligned=teammates.map(q=>{const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz);return {q,d,cos:d>.1?(dx*ax+dz*az)/d:-1};}).filter(v=>v.cos>.3);
      aligned.sort((a,b)=>b.cos-a.cos||a.d-b.d);
      return aligned[0]?.q||null;
    }
    const moving = hypot(p.vx, p.vz) > 1;
    const [hx, hz] = moving ? normalize(p.vx, p.vz) : [dir, 0];
    const opponents = s.players.filter(q => q.team !== p.team && !q.goalie && !this.isVaulting(q));
    const passScore = q => {
      const dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz);
      const open = Math.min(...opponents.map(o => hypot(q.x - o.x, q.z - o.z)));
      const alignment = (dx * hx + dz * hz) / Math.max(1, d);
      let lanePenalty=0;
      if(p.motion33&&this.isComputerTeam(p.team)){
        for(const o of opponents){
          const u=clamp(((o.x-p.x)*dx+(o.z-p.z)*dz)/(d*d||1),.08,.96);
          const intercept=hypot(o.x+o.vx*u*d/18-p.x-dx*u,o.z+o.vz*u*d/18-p.z-dz*u);
          lanePenalty=Math.max(lanePenalty,Math.max(0,1.45-intercept)*5);
        }
      }
      return alignment * 7 - lanePenalty + clamp(dx * dir, -8, 8) * .3 + Math.min(open, 7) * .8 - Math.abs(d - 9) * .45;
    };
    teammates.sort((a, b) => passScore(b) - passScore(a));
    const target = preferredTargetId?teammates.find(q=>q.id===preferredTargetId):teammates[0];
    return target||null;
  }

  releasePass(p, targetId, tactical=false,{direct=false,touchLevel=0,windupPass=false,passAccuracy=0}={}) {
    const s=this.state,puck=s.puck,target=this.player(targetId);
    if (!p || p.stun>0 || this.isVaulting(p) || (direct?puck.owner!==null:puck.owner!==p.id) || !s.players.includes(target) || this.isVaulting(target) || target.team!==p.team) return false;
    // Recheck at blade contact: the receiver can cross blue during windup.
    if(!this.passTargetAllowed(p,target))return false;
    this.goalieShotStats.clearActive();
    const distance = hypot(target.x - p.x, target.z - p.z);
    const speed = p.goalie?clamp(7+distance*.78,8,18):clamp(15 + distance * .35, 16, 24);
    const travel = distance / speed;
    // Aim once at the receiver's current blade and a bounded velocity lead.
    // The free puck remains ballistic and can still miss or be intercepted.
    const blade=target.goalie?{x:target.x,z:target.z}:stickContactWorld(target);
    const outlet=!direct&&p.goalie&&p.motion33&&p.ir40?outlet68(p,s.attack[p.team]):null;
    const origin=outlet||(direct?{...puck}:(tactical||p.motion33)&&!p.goalie?stickContactWorld(p,{release:true}):puck);
    const aim=target.motion47&&!target.goalie?lead59(origin,blade,target,speed):
      {x:blade.x+target.vx*travel*.65,z:blade.z+target.vz*travel*.65};
    let [nx,nz]=normalize(aim.x-origin.x,aim.z-origin.z);
    if(direct||windupPass){const amount=direct?.16:.09,reduction=direct?SKILL_DEFINITIONS.touch_pass.maximum*clamp(touchLevel,0,1):clamp(passAccuracy,0,SKILL_DEFINITIONS.hidden_pass.accuracyMaximum);const error=(this.random()-.5)*amount*(1-reduction);const x=nx*Math.cos(error)-nz*Math.sin(error);nz=nx*Math.sin(error)+nz*Math.cos(error);nx=x;}
    puck.owner = null;
    this.situationalSkills.endControl(p);
    if(!direct&&!p.goalie)Object.assign(puck,stickContactWorld(p,{release:true}));else if(!direct){
      puck.x=outlet?.x??p.x+nx*.32;puck.z=outlet?.z??p.z+nz*.32;puck.y=PUCK_H;
    }
    puck.vx = nx * speed; puck.vz = nz * speed; puck.vy = p.goalie?0:.2;
    if(p.goalie){s.goaliePossession=null;p.freezeRemaining=0;p.saveCaught=false;}
    p.cooldown = Math.max(p.cooldown, .25);
    this.lastTouch = p.id;
    this.lastShooter = p.id;
    this.shotTeam = null;
    this.shotContext = null;
    this.receptionTeam = p.team;
    this.passContext={team:p.team,passerId:p.id,targetId:target.id,releasedAt:this.elapsed,fromZ:origin.z};
    this.receiveLock = p.goalie ? .025 : .12;
    this.shotAge = 0;
    this.markIcing(p, puck.vx);
    if (!s.cpuMatch && p.team === s.playerTeam) s.controlledId = target.id;
    this.emit('pass', 'Передача', p.team);
    return true;
  }

  check() {
    if (this.state.paused || this.state.phase !== 'playing') return false;
    const p=this.player(this.state.controlledId);
    if(p?.goalie && this.state.puck.owner===p.id){
      if(this.pendingActions.get(p.id)?.type==='pass')return false;
      if(p.freezeRemaining>HOLD_SECONDS-COVER_MIN){p.coverRequested=true;return true;}
      return this.freezeGoalie(p);
    }
    if(!p || p.goalie || p.stun>0 || p.cooldown>0 || p.dekeRecovery) return false;
    if(this.shotHold?.id===p.id)this.cancelAction(p.id);
    if(this.pendingActions.has(p.id)||this.isVaulting(p))return false;
    p.actionAimHeading=p.heading;p.cooldown=.38;
    return this.beginAction(p,'poke',{},true);
  }

  bodyCheck() {
    if(this.state.paused || this.state.phase!=='playing')return false;
    const p=this.player(this.state.controlledId);
    if(!p || p.goalie || p.stun>0 || p.cooldown>0 || p.dekeRecovery)return false;
    if(this.shotHold?.id===p.id)this.cancelAction(p.id);
    p.actionAimHeading=p.heading;p.cooldown=.85;
    return this.beginAction(p,'check',{},true);
  }

  executePoke(p) {
    const s=this.state,puck=s.puck,owner=this.player(puck.owner);
    if(!p || p.goalie || p.stun>0 || this.isVaulting(p) || !s.players.includes(p))return false;
    const dx=puck.x-p.x,dz=puck.z-p.z,d=hypot(dx,dz);
    const forward=(dx*Math.cos(p.heading)+dz*Math.sin(p.heading))/Math.max(.01,d);
    // A normal poke reaches for the puck, never selects a nearby off-puck body.
    if(puck.y>.32 || d>1.95 || forward<.12 || owner?.team===p.team || (owner?.goalie&&owner.saveCaught))return false;
    if(this.handlePuckTouch(p))return true;
    this.goalieShotStats.clearActive();
    // Record the stick position at separation. The original carrier
    // finishes the rake even when the puck has already been knocked free.
    if(owner?.drawWon&&drawClock56(owner,s)){
      const c=Math.cos(owner.heading),sn=Math.sin(owner.heading);
      const dx=puck.x-owner.x,dz=puck.z-owner.z;
      owner.drawLoss56={clock:s.timeLeft,x:dx*sn-dz*c,z:dx*c+dz*sn};
    }
    if(owner){this.cancelAction(owner.id);this.situationalSkills.endControl(owner);owner.dekeRecovery=null;}
    const [nx,nz]=normalize(dx,dz);
    puck.owner=null;puck.vx=nx*4.2+p.vx*.3;puck.vz=nz*4.2+p.vz*.3;puck.vy=.12;
    // The displaced carrier, not the defender, has the brief re-collection
    // lock. Otherwise a successful poke prevented the checker from recovering.
    this.lastTouch=p.id;this.lastShooter=owner?.id||null;this.shotAge=0;this.receiveLock=.08;
    this.shotTeam=null;this.receptionTeam=null;this.passContext=null;this.icing=null;
    this.emit('poke','Отбор клюшкой',p.team);return true;
  }

  executeCheck(p, animate = true, intended = null) {
    const s = this.state;
    if (!p || p.goalie || p.stun > 0 || this.isVaulting(p) || (animate && p.cooldown > 0)) return false;
    const targets = s.players.filter(q => {
      const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz);
      return q.team!==p.team && !q.goalie && !this.isVaulting(q) && d<1.45 &&
        (dx*Math.cos(p.heading)+dz*Math.sin(p.heading))/Math.max(.01,d)>.15;
    });
    targets.sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z));
    const q=targets[0];
    if(intended&&q!==intended)return false;
    if(animate){p.action='check';p.actionDuration=ACTION_TIMING.check.duration;p.actionTimer=p.actionDuration;p.actionContact=0;p.actionReleased=true;}
    p.cooldown = .85;
    p.vx += Math.cos(p.heading) * 1.1;
    p.vz += Math.sin(p.heading) * 1.1;
    if (!q) return false;
    const isPuckCarrier = s.puck.owner === q.id;
    const contestingPuck = !s.puck.owner && this.distanceToPuck(q) < 1.65;
    if (!isPuckCarrier && !contestingPuck) {
      this.signalPenalty(p, 'Помеха игроку');
      return true;
    }
    const nearBoards = Math.abs(q.z) > 11.5 || Math.abs(q.x) > 28;
    const towardBoards = (p.vz * Math.sign(q.z) > 4.5 && Math.abs(q.z) > 11.5) || (p.vx * Math.sign(q.x) > 4.5 && Math.abs(q.x) > 28);
    if (nearBoards && towardBoards) {
      this.signalPenalty(p, 'Толчок на борт');
      return true;
    }
    const [nx, nz] = normalize(q.x - p.x, q.z - p.z);
    const impact = hypot(p.vx - q.vx, p.vz - q.vz);
    q.vx += nx * (3 + impact * .3); q.vz += nz * (3 + impact * .3);
    const qFacing=(p.x-q.x)*Math.cos(q.heading)+(p.z-q.z)*Math.sin(q.heading);
    const braced=isPuckCarrier&&q.skillBraceUntil>=this.elapsed&&qFacing>0&&this.situationalSkills.activate(q,'steel_balance',this.elapsed);
    const balance=(braced||q.action==='hit')?this.situationalSkills.strength(q,'steel_balance',this.elapsed):0;
    // Preserve the same release anchor as a poke during draw recovery.
    // Only the visual faceoff grip consumes this short-lived local point.
    if(isPuckCarrier&&q.drawWon&&drawClock56(q,s)){
      const c=Math.cos(q.heading),sn=Math.sin(q.heading);
      const dx=s.puck.x-q.x,dz=s.puck.z-q.z;
      q.drawLoss56={clock:s.timeLeft,check75:true,x:dx*sn-dz*c,z:dx*c+dz*sn};
    }
    q.kneeFall33=!!(q.motion33&&!braced&&!nearBoards&&impact>5.6);
    q.stun = (q.kneeFall33?.32:0)+(.55 + Math.min(.6, impact * .05))*(1-SKILL_DEFINITIONS.steel_balance.maximum*balance);
    this.cancelAction(q.id);
    q.action = 'hit'; q.actionTimer = q.stun; q.actionDuration=q.stun;
    q.hitDirection={x:nx,z:nz};q.hitStrength=clamp(impact/8,.25,1);
    if (s.puck.owner === q.id) this.releasePossession(q, nx * 6 + p.vx * .5, nz * 6 + p.vz * .5);
    s.hits[p.team]++;
    this.emit('hit', 'Силовой приём', p.team,{x:p.x,z:p.z});
    return true;
  }

  releasePossession(p, vx, vz) {
    this.goalieShotStats.clearActive();
    this.cancelAction(p.id);
    this.situationalSkills.endControl(p);
    if(p.goalie){this.state.goaliePossession=null;p.freezeRemaining=0;p.saveCaught=false;}
    const puck = this.state.puck;
    puck.owner = null; puck.vx = vx; puck.vz = vz; puck.vy = .65;
    p.dekeRecovery=null;
    this.lastTouch = p.id;
    this.lastShooter = p.id;
    this.receiveLock = .18;
    this.passContext = null;
    this.shotTeam = null;
    this.receptionTeam = null;
    this.shotAge = 0;
    this.icing = null;
  }

  protectCatch(){
    const s=this.state,g=this.player(s.puck.owner);
    if(!g?.goalie)return;
    for(const p of s.players){
      if(p.goalie||this.isVaulting(p))continue;
      const dx=p.x-g.x,dz=p.z-g.z,d=hypot(dx,dz);
      const min=p.team===g.team?.95:1.32;
      if(d>min+.55)continue;
      const nx=d>.001?dx/d:s.attack[g.team],nz=d>.001?dz/d:0;
      if(d<min){p.x=g.x+nx*min;p.z=g.z+nz*min;}
      const speed=(p.vx-g.vx)*nx+(p.vz-g.vz)*nz;
      const correction=Math.max(0,-speed-4*Math.max(0,d-min));
      if(correction>0){
        p.vx+=nx*correction;p.vz+=nz*correction;p.skateDrive=0;p.skateBrake=1;
      }
    }
  }

  playerCollisions(dt) {
    const players = this.state.players.filter(p=>!this.isVaulting(p));
    for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      if((a.goalie&&a.id===this.state.puck.owner)||(b.goalie&&b.id===this.state.puck.owner))continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const distance = hypot(dx, dz);
      const radius = a.goalie || b.goalie ? .91 : .76;
      if (distance >= radius) continue;
      if ((a.goalie||b.goalie)&&resolveCreaseContact(this.state,a.goalie?a:b,a.goalie?b:a))continue;
      const nx = distance > .001 ? dx / distance : 1;
      const nz = distance > .001 ? dz / distance : 0;
      const shift = (radius - distance) * .5;
      a.x -= nx * shift; a.z -= nz * shift; b.x += nx * shift; b.z += nz * shift;
      const relative = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (relative < 0) {
        const impulse = -relative * .52;
        if(a.motion33&&b.motion33&&a.team!==b.team&&relative<-1.2){
          const strength=clamp(-relative/7,0,1);
          a.bump33=-strength*(nx*Math.sin(a.heading)-nz*Math.cos(a.heading));
          b.bump33=strength*(nx*Math.sin(b.heading)-nz*Math.cos(b.heading));
        }
        a.vx -= nx * impulse; a.vz -= nz * impulse;
        b.vx += nx * impulse; b.vz += nz * impulse;
      }
      if (a.team !== b.team && !a.goalie && !b.goalie) {
        const owner = this.player(this.state.puck.owner);
        const defender = owner === a ? b : owner === b ? a : null;
        if (defender && defender.stun <= 0 && this.random() < dt * (relative < -4 ? 2.6 : .65)) {
          this.releasePossession(owner, defender.vx * .6 + nx * 2, defender.vz * .6 + nz * 2);
        }
      }
    }
  }

  updatePuck(dt) {
    const s = this.state, puck = s.puck;
    const owner = this.player(puck.owner);
    if (owner) {
      const oldX = puck.x, oldZ = puck.z, oldY = puck.y;
      const dir = s.attack[owner.team];
      if(owner.goalie){
        puck.x=owner.x+dir*.32;puck.z=owner.z+(owner.heldPuckSide||0);
        puck.y=owner.heldPuckHeight||.55;
        if(owner.action==='pass'&&owner.actionContact>0){
          const t=clamp((owner.actionDuration-owner.actionTimer)/owner.actionContact,0,1);
          const aim=owner.motion33&&owner.ir40?outlet68(owner,dir):null;
          const lower=aim?t*t*(3-2*t):t*t;
          puck.y+=(PUCK_H-puck.y)*lower;
          const weight=aim?t*(2-t):t;
          // Carry a low cover over the top edge of the pad before
          // putting the puck down on the forehand.
          if(aim)puck.y+=.092*16*t*t*(1-t)*(1-t)*clamp((.55-owner.heldPuckHeight)/.24,0,1);
          puck.x+=((aim?.x??owner.x+Math.cos(owner.heading)*.32)-puck.x)*weight;
          puck.z+=((aim?.z??owner.z+Math.sin(owner.heading)*.32)-puck.z)*weight;
        }
        puck.vx=puck.vz=puck.vy=0;return;
      }
      const angle = hypot(owner.vx, owner.vz) > .3 ? owner.heading : (dir === 1 ? 0 : Math.PI);
      if(owner.dekeRecovery)owner.dekeRecovery.exitShift=owner.stickShift||0;
      const drawPocket=owner.drawRole==='C'&&(owner.action==='faceoff'||owner.action==='poke')&&drawPocket56(owner,s);
      if(drawPocket){puck.x=drawPocket.x;puck.z=drawPocket.z;puck.y=PUCK_H;}
      else Object.assign(puck,stickContactWorld(owner));
      if(owner.motion33&&owner.reception33&&!owner.reception33.capture59){
        const r=owner.reception33;
        r.age+=dt;
        const u=Math.min(1,r.age/.125),w=1-u*u*(3-2*u);
        const coast=.027*(1-Math.exp(-r.age/.027));
        puck.x+=(r.x+r.vx*coast-puck.x)*w;
        puck.z+=(r.z+r.vz*coast-puck.z)*w;
        if(u>=1)owner.reception33=null;
      }
      puck.vx = owner.vx; puck.vz = owner.vz; puck.vy = 0;
      this.rinkCollision(puck, PUCK_R, .75);
      // A lateral stick transfer is swept against player bodies. It cannot drag
      // an owned puck through an intervening skater.
      if((owner.motion33&&owner.ir40)||owner.action==='deke'||owner.dekeRecovery||Math.abs((owner.stickShift||0)-(owner.skillPreviousShift||0))>.001){
        const dx=puck.x-oldX,dz=puck.z-oldZ,length2=dx*dx+dz*dz;
        const obstacle=s.players.find(q=>q!==owner&&!this.isVaulting(q)&&(()=>{
          // Do not repeatedly eject a puck that was already overlapping in a
          // previous frame; only stop a newly entering swept transfer.
          if(hypot(q.x-oldX,q.z-oldZ)<=.25+PUCK_R)return false;
          const t=length2>1e-9?clamp(((q.x-oldX)*dx+(q.z-oldZ)*dz)/length2,0,1):0;
          return hypot(q.x-(oldX+dx*t),q.z-(oldZ+dz*t))<.25+PUCK_R;
        })());
        if(obstacle){
          if(this.situationalSkills.diagnostics)this.situationalSkills.log.push({id:'transfer-body-contact',playerId:owner.id,at:this.elapsed});
          const t=length2>1e-9?clamp(((obstacle.x-oldX)*dx+(obstacle.z-oldZ)*dz)/length2,0,1):0;
          puck.x=oldX+dx*t;puck.z=oldZ+dz*t;const [nx,nz]=normalize(puck.x-obstacle.x,puck.z-obstacle.z);
          this.releasePossession(owner,owner.vx*.2+nx*1.5,owner.vz*.2+nz*1.5);return;
        }
      }
      const frameHit=this.postCollision(puck,oldX,oldZ,oldY);
      if(frameHit){
        puck.x=frameHit.x;puck.y=frameHit.y;puck.z=frameHit.z;
        if(this.detectGoal(oldX,oldZ,oldY)){this.netCollision(puck,PUCK_R,oldX,oldZ,oldY);return;}
        const dot=puck.vx*frameHit.nx+puck.vy*frameHit.ny+puck.vz*frameHit.nz;
        if(dot<0){puck.vx-=frameHit.nx*dot*(1+frameHit.restitution);puck.vy-=frameHit.ny*dot*(1+frameHit.restitution);puck.vz-=frameHit.nz*dot*(1+frameHit.restitution);}
        this.emit('post',frameHit.text,this.shotTeam,frameHit.bar?'bar':'upright');
      }else if(this.detectGoal(oldX,oldZ,oldY)){this.netCollision(puck,PUCK_R,oldX,oldZ,oldY);return;}
      const netHit=this.netCollision(puck,PUCK_R,oldX,oldZ,oldY);
      if(frameHit||netHit){puck.owner=null;this.cancelAction(owner.id);this.situationalSkills.endControl(owner);}

      return;
    }
    // Substeps bound player/net checks. Thin goal tubes additionally use a
    // swept test: even a short step can skip a grazing contact completely.
    const steps = Math.max(1, Math.ceil(hypot(puck.vx, puck.vz) * dt / .24));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      const oldX = puck.x, oldZ = puck.z, oldY = puck.y;
      puck.x += puck.vx * step; puck.z += puck.vz * step;
      puck.y += puck.vy * step;
      puck.vy -= 9.81 * step;
      if (puck.y < PUCK_H) {
        puck.y = PUCK_H;
      }
      const drag = Math.exp(-(puck.y > PUCK_H+.005 ? .025 : .14) * step);
      puck.vx *= drag; puck.vz *= drag;
      if (hypot(puck.vx, puck.vz) < .075) { puck.vx = 0; puck.vz = 0; }
      const frameHit = this.postCollision(puck, oldX, oldZ, oldY);
      // Compare contact times with the goal frame and goal plane: a teammate
      // may redirect a shot only where the swept puck actually meets them.
      const from={x:oldX,y:oldY,z:oldZ},to={x:puck.x,y:puck.y,z:puck.z};
      const ignoreId=this.tipContact&&this.elapsed<this.tipContact.until?this.tipContact.id:null;
      const tip=this.shotTeam&&!puck.goalNet?findAttackingDeflection({from,to,puck,players:s.players.filter(q=>!this.isVaulting(q)),team:this.shotTeam,shooterId:this.lastShooter,ignoreId}):null;
      const sign=this.shotTeam?s.attack[this.shotTeam]:0,goalPlane=sign*(GOAL_X+PUCK_R);
      const goalTime=sign&&oldX*sign<GOAL_X+PUCK_R&&puck.x*sign>=GOAL_X+PUCK_R?(goalPlane-oldX)/(puck.x-oldX):Infinity;
      // Test the moving IR40 mesh along the whole flight, including high
      // shots, before any post, deflection or goal ends this substep.
      // Compare times before awarding a deflection, a post hit or a goal.
      let lowHit=null;
      if(!puck.goalNet&&Math.abs(puck.x)>GOAL_X-5&&s.phase==='playing'){
        for(const g of s.players){
          if(!g.goalie||this.pendingActions.get(g.id)?.payload.oneTouch)continue;
          const locked=g.id===this.lastShooter&&this.shotAge<.38;
          const mask=locked&&!this.shotTeam&&g.action==='save'&&Math.max(oldY,puck.y)>.41?g.keeper68?.ricochetMask72:0;
          if(locked&&!mask)continue;
          const hit=lowCandidate71(g,s,from,puck,(this.stepDuration71??dt)-dt+i*step,step,mask);
          if(hit&&hit.entry.u<(lowHit?.entry.u??Infinity))lowHit=hit;
        }
      }
      if(lowHit&&lowHit.entry.u<Math.min(tip?.t??Infinity,frameHit?.t??Infinity,goalTime)){
        if(lowHit.secondary){deflect72(lowHit.player,puck,lowHit,step);continue}
        if(this.tryPossession(oldX,oldZ,oldY,step,lowHit))return;
        continue;
      }
      if(tip&&tip.t<(frameHit?.t??Infinity)&&tip.t<goalTime){
        if(this.handlePuckTouch(tip.player))return;
        puck.x=oldX+(to.x-oldX)*tip.t+tip.nx*.0001;puck.z=oldZ+(to.z-oldZ)*tip.t+tip.nz*.0001;puck.y=oldY+(to.y-oldY)*tip.t;
        const intentional=tip.kind==='stick'&&this.shotContext?.tipPlayerId===tip.player.id;
        if(applyAttackingDeflection(puck,tip,intentional)){
          this.tipContact={id:tip.player.id,until:this.elapsed+.06};this.lastTouch=tip.player.id;
          this.shotAge=0;this.receiveLock=.1;this.goaliePredictionCache?.clear();
          if(this.shotContext){this.shotContext.lastDeflection={playerId:tip.player.id,kind:tip.kind,intentional,at:this.elapsed};this.shotContext.tipPlayerId=null;}
          if(this.goalieShotStats.active){this.goalieShotStats.active.deflection={playerId:tip.player.id,kind:tip.kind,intentional,at:this.elapsed};if(tip.kind==='stick')this.goalieShotStats.active.type='deflection';}
          this.emit('deflection',intentional?'Подставил клюшку!':'Рикошет',tip.player.team);
          continue;
        }
        Object.assign(puck,to);
      }
      if (frameHit) {
        puck.x = frameHit.x; puck.y = frameHit.y; puck.z = frameHit.z;
        // A goal-line crossing before contact still counts. Evaluate this
        // first segment with incoming velocity, before reflecting the puck.
        if (this.detectGoal(oldX, oldZ, oldY)) {this.netCollision(puck,PUCK_R,oldX,oldZ,oldY);return;}
        const dot = puck.vx * frameHit.nx + puck.vy * frameHit.ny + puck.vz * frameHit.nz;
        if (dot < 0) {
          const impulse = dot * (1 + frameHit.restitution);
          puck.vx -= frameHit.nx * impulse;
          puck.vy -= frameHit.ny * impulse;
          puck.vz -= frameHit.nz * impulse;
          this.emit('post',frameHit.text,this.shotTeam,frameHit.bar?'bar':'upright');
        }
        // Clamp motion at the first contact instead of advancing through the
        // tube. Later substeps continue the rebound; the tiny skin separates
        // a resting/separating puck without repeatedly reversing its velocity.
        puck.x += frameHit.nx * .00001;
        puck.y += frameHit.ny * .00001;
        puck.z += frameHit.nz * .00001;
      } else if (this.detectGoal(oldX, oldZ, oldY)) {this.netCollision(puck,PUCK_R,oldX,oldZ,oldY);return;}
      this.observeIcingCrossing(oldX,puck.x,oldZ,oldY);
      this.netCollision(puck, PUCK_R,oldX,oldZ,oldY);
      if(puck.y<=PUCK_H+1e-8&&puck.vy<0)puck.vy=Math.abs(puck.vy)>1.4?-puck.vy*.22:0;
      const beforeX=puck.vx,beforeZ=puck.vz;
      this.rinkCollision(puck, PUCK_R, .77);
      if(Math.hypot(beforeX-puck.vx,beforeZ-puck.vz)>3)cue(s,'board',puck.y>1.1?'glass':'wood');
      if(this.tryOneTouch(oldX,oldZ))continue;
      if (this.tryPossession(oldX,oldZ,oldY,step)) return;
    }
  }

  tryPossession(oldX=this.state.puck.x,oldZ=this.state.puck.z,oldY=this.state.puck.y,substep=0,lowHit=null) {
    const s = this.state, puck = s.puck;
    if(puck.goalNet)return false;
    const speed = hypot(puck.vx, puck.vz);
    const feed=this.passContext&&!this.shotTeam&&this.receptionTeam===this.passContext.team;
    let first=null;
    const nearby=[];
    for(const p of s.players){
      if(lowHit){
        if(p===lowHit.player){nearby.push(p);break}
        continue;
      }
      if(p.stun>0||this.isVaulting(p))continue;
      const d=hypot(p.x-puck.x,p.z-puck.z);
      if(feed&&p.motion47&&!p.goalie){
        // The passer cannot recover his own release immediately. Other
        // sticks may meet a short feed sooner than the legacy 120 ms lock.
        if(d>2.35||speed>26||this.pendingActions.has(p.id)||
           (p.id===this.lastShooter&&this.shotAge<.38))continue;
        const hit=passHit59(p,puck,oldX,oldZ,oldY);
        if(hit&&(!first||hit.t<first.hit.t||hit.t===first.hit.t&&hit.gap<first.hit.gap))first={p,hit};
      }else if(d<(p.goalie?goalieCollisionRadius(p):1.40))nearby.push(p);
    }
    if(first){
      const {p,hit}=first;
      puck.x=hit.x;puck.z=hit.z;puck.y=hit.y;
      p.catchYaw57=hit.yaw;p.catchReach57=hit.reach;
      this.takePossession(p,hit);
      return true;
    }
    nearby.sort((a, b) => this.distanceToPuck(a) - this.distanceToPuck(b));
    for (const p of nearby) {
      if(this.pendingActions.get(p.id)?.payload.oneTouch)continue;
      if (p.id === this.lastShooter && this.shotAge < .38) continue;
      if (this.receiveLock > 0 && !p.goalie && !(this.shotTeam&&p.team!==this.shotTeam&&speed>15)) continue;
      if (p.goalie) {
        if(!lowHit&&substep>0&&p.motion33&&p.keeper68&&ready71(p.ir40))continue;
        const dir=s.attack[p.team],contact=lowHit?.contact??goalieCollisionRegion(p,puck,dir);if(!contact)continue;
        this.passContext=null;this.receptionTeam=null;
        if(this.handlePuckTouch(p))return true;
        const entry=lowHit?.entry??handEntry70(p,puck,contact,oldX,oldY,oldZ);
        if(lowHit)commitLow71(p,entry,puck);
        if(entry){
          puck.x=entry.x;puck.y=entry.y;puck.z=entry.z;
          contact.lateral=entry.lateral;contact.forward=entry.forward;
        }
        const {cosine,sine,forward,lateral,gloveReach}=contact;
        if(contact.kind==='stick'){
          // A real blade-sized contact in front of the dropped goalkeeper,
          // rather than a remote save or a full-body turn toward the end boards.
          const boardSide=p.goaliePostSide||Math.sign(p.z)||Math.sign(puck.z)||1;
          this.noteGoalieSave(p,contact.kind);
          this.setGoalieSave(p,{x:puck.x,y:puck.y,z:puck.z},false,false);p.goalieStickTimer=.24;
          puck.vx=dir*clamp(speed*.34,3,10);puck.vz=boardSide*clamp(speed*.16,2.5,6);puck.vy=.12;
          if(lowHit){
            const rest=(1-entry.u)*substep;
            puck.x+=rest*puck.vx;puck.z+=rest*puck.vz;puck.y+=rest*puck.vy;
          }else{puck.x+=dir*.035;puck.z+=boardSide*.025}
          this.lastShooter=p.id;this.shotAge=0;this.shotTeam=null;this.receiveLock=.12;this.icing=null;
          this.emit('save','Вратарь отвёл шайбу клюшкой',p.team,'stick');return false;
        }
        // Body/pad contact is solid; difficulty changes movement and anticipation,
        // never whether a puck can randomly pass through the same geometry.
        const softCenter=Math.abs(lateral)<.24&&speed<23;
        // A late redirection can hit the rim of the catcher while the
        // blocker is still committed. The puck cannot settle in a pocket
        // that has not opened to the shot yet.
        const hands=p.keeper68;
        const wrongWay=hands?.deflect>.45&&hands.meet<.18&&hands.glove<.23;
        const gloveCatch=gloveReach&&lateral*(getGrip(p).catcherHand==='L'?1:-1)>0&&speed<37&&!wrongWay;
        const caught=lowHit&&entry.y>=.43
          ?gloveCatch||(entry.bone===2||entry.bone===1)&&softCenter
          :speed<8||softCenter||gloveCatch;
        this.noteGoalieSave(p,contact.kind);
        this.setGoalieSave(p,{x:puck.x,y:puck.y,z:puck.z},false,caught);p.cooldown=.25;
        const description=contact.kind==='mask'?'Шайба попала в маску!':
          contact.kind==='chest'?'Вратарь принял бросок на грудь!':
          contact.kind==='sleeve'?'Вратарь отбил рукой!':'Вратарь в игре!';
        this.emit('save',description,p.team,gloveCatch?'pocket':lowHit&&contact.kind==='body-hands'?(entry.bone===9?'block':'blocker'):puck.y<.43?'pad':caught?'block':'blocker');
        if (!caught) {
          const incident=puck.vx*cosine+puck.vz*sine;
          // A fast front shot can finish a substep behind the pelvis.
          // Reflect its incident normal, not the sign of that last sample.
          const normal=p.motion33&&p.keeper68&&p.ir40&&Math.abs(incident)>2?-Math.sign(incident):Math.sign(forward)||1;
          const outward=normal*clamp(Math.abs(incident)*.36,4,14),across=(Math.sign(lateral)||1)*clamp(speed*.13,2,7);
          puck.vx=cosine*outward+sine*across;
          puck.vz=sine*outward-cosine*across;
          puck.vy=puck.y<.43?.65:1.4;
          if(lowHit||p.motion33&&p.keeper68&&p.ir40){
            // The outgoing puck travels only for the remaining fraction
            // of this substep. The shooter's lock prevents a second save
            // by the same keeper as the puck separates.
            if(lowHit&&entry.bone===9)release72(p,puck,entry);
            const rest=entry?(1-entry.u)*substep:0;
            puck.x+=rest*puck.vx;puck.z+=rest*puck.vz;puck.y+=rest*puck.vy;
          }else{
            puck.x=p.x+cosine*normal*.58+sine*lateral;
            puck.z=p.z+sine*normal*.58-cosine*lateral;
          }
          if(lowHit)remainder72(p,s,entry,substep);
          this.lastShooter = p.id; this.shotAge = 0; this.shotTeam = null;
          this.receiveLock = .1;
          this.icing = null;
          return false;
        }
        this.takePossession(p);
        return true;
      }
      if (puck.y > .5) continue;
      const d = this.distanceToPuck(p);
      if (this.shotTeam && speed > 15) {
        if (p.team === this.shotTeam || d > .5) continue;
        if(this.handlePuckTouch(p))return true;
        if(this.goalieShotStats.active)this.goalieShotStats.active.deflection={playerId:p.id,kind:'defender-body',at:this.elapsed};
        // A shot can strike a defender's shin pads; it is not caught on the stick.
        if(p.position==='D'){
          const prepared=p.action==='block'&&p.actionTimer>0;
          const severity=clamp((speed-15)/30,.15,1)*(prepared?.45:1);
          p.injuryTimer=Math.max(p.injuryTimer||0,(prepared?1.2:2)+severity*(prepared?3:3.5));
          p.injurySeverity=Math.max(p.injurySeverity||0,severity);
          const side=(puck.x-p.x)*Math.sin(p.heading)-(puck.z-p.z)*Math.cos(p.heading);
          p.injuryLeg=side>=0?'L':'R';p.stamina=clamp(p.stamina-(.01+.05*severity),0,1);
          this.emit('shot-block','Защитник заблокировал бросок',p.team);
        }
        puck.vx *= .35; puck.vz = puck.vz * .35 + (puck.z - p.z) * 8;
        puck.vy = 1.3;
        this.shotTeam = null; this.receiveLock = .1;
        this.icing = null;
        return false;
      }
      if (speed > 26 || (speed > 11 && p.team !== this.receptionTeam && d > .7)) continue;
      // A poke can knock the puck past the far skate. Proximity of the
      // body alone must not pull it through the opponent onto the blade.
      if(p.action==='poke'&&p.actionReleased&&this.lastTouch===p.id){
        const pocket=drawPocket56(p,s);
        if(pocket&&hypot(puck.x-pocket.x,puck.z-pocket.z)>.28)continue;
      }
      this.takePossession(p);
      return true;
    }
    return false;
  }

  takePossession(p,hit=null) {
    if(!p||this.isVaulting(p))return false;
    if(this.handlePuckTouch(p,true))return false;
    this.goalieShotStats.clearActive();
    const s = this.state;
    const wasFree=!s.puck.owner;
    if(s.puck.owner&&s.puck.owner!==p.id){const previous=this.player(s.puck.owner);if(previous)this.situationalSkills.endControl(previous);}
    if(s.puck.owner && s.puck.owner!==p.id){
      const previous=this.player(s.puck.owner);this.cancelAction(s.puck.owner);
      if(previous)previous.dekeRecovery=null;
      if(previous?.goalie){s.goaliePossession=null;previous.freezeRemaining=0;previous.saveCaught=false;}
    }
    if(!p.goalie&&s.puck.owner!==p.id){
      p.skillReceivedAt=this.elapsed;
      p.skillReboundUntil=wasFree&&p.skillLastOwnShotId===this.shotContext?.id&&this.elapsed-(p.skillLastOwnShotAt??-Infinity)<=3?this.elapsed+.55:0;
      // The shooter can regain control while the blade is still high.
      // Carry the recovery start in replays, even after reception33 expires.
      if(p.skillReboundUntil&&p.motion47&&p.actionReleased&&p.action==='shoot'&&
         p.shotVariant==='backhand'&&p.load33?.action==='shoot'){
        p.load33.recovery64=p.actionTimer;
      }
      p.receiveTimer=.34;p.receiveSpeed=hypot(s.puck.vx-p.vx,s.puck.vz-p.vz);p.receiveDirection=Math.atan2(s.puck.vz-p.vz,s.puck.vx-p.vx);
      // A fast lateral pass takes longer to settle and makes a rushed shot
      // less accurate. This is a small gameplay heuristic, not player tracking.
      const sideApproach=Math.abs(Math.sin(p.receiveDirection-p.heading));
      p.receiveQuality=clamp(1-Math.max(0,p.receiveSpeed-10)/28*.35-sideApproach*.12,.55,1);
      const pass=this.passContext,dir=s.attack[p.team];
      if(pass?.team===p.team&&pass.passerId!==p.id)p.positionalPassCooldownUntil=this.elapsed+1.1;
      const quick=pass&&pass.team===p.team&&pass.targetId===p.id&&this.elapsed-pass.releasedAt<1.5&&Math.abs(p.z-pass.fromZ)>2&&GOAL_X-dir*p.x<12;
      p.quickShotUntil=quick?this.elapsed+.8:0;
      p.quickShotReadyAt=quick?this.elapsed+.08+(1-p.receiveQuality)*.14:0;
      if(pass?.inside&&pass.targetId===p.id)this.insideReceiver=p;
      if(quick&&p.id!==s.controlledId)p.aiTimer=0;
    }
    const pass=this.passContext;
    s.puck.owner = p.id;
    this.passContext=null;
    if(p.motion33&&!p.goalie&&wasFree){
      p.reception33={x:s.puck.x,z:s.puck.z,vx:s.puck.vx,vz:s.puck.vz,age:0};
      if(hit?.capture59)Object.assign(p.reception33,hit);
      if(p.motion47&&pass?.team===p.team&&pass.passerId!==p.id&&this.receptionTeam===p.team)
        p.reception33.fromPass57=true;
    }
    s.puck.vx=p.vx;s.puck.vz=p.vz;s.puck.vy=0;
    p.soloRun=null;p.possessionTime = 0;
    this.lastTouch = p.id;
    this.shotTeam = null; this.receptionTeam = null;
    this.icing = null;
    this.offsideShotTeam = null;
    if(p.goalie){
      p.freezeRemaining=HOLD_SECONDS;p.saveCaught=true;p.coverRequested=false;
      p.coverKind=p.saveType||'butterfly';p.coverLow=s.puck.y<.65;
      p.heldPuckHeight=clamp(s.puck.y,(p.motion33&&p.ir40) ? .355 : .28,1.15);p.heldPuckSide=clamp(s.puck.z-p.z,-.35,.35);
      s.goaliePossession={playerId:p.id,team:p.team,remaining:HOLD_SECONDS};this.protectCatch();
    }
    if (!s.cpuMatch && p.team === s.playerTeam) s.controlledId = p.id;
  }

  rinkCollision(body, radius, restitution) {
    const maxX = RINK.halfLength - radius, maxZ = RINK.halfWidth - radius;
    const corner = RINK.cornerRadius - radius;
    const cornerX = RINK.halfLength - RINK.cornerRadius;
    const cornerZ = RINK.halfWidth - RINK.cornerRadius;
    // The curved section replaces both straight boards in the corner. Use
    // the original contact normal before any flat-wall clamping can distort it.
    const ax = Math.abs(body.x), az = Math.abs(body.z);
    if (ax > cornerX && az > cornerZ) {
      const cx = ax - cornerX, cz = az - cornerZ;
      const d = hypot(cx, cz);
      if (d > corner) {
        const nx = cx / d * Math.sign(body.x), nz = cz / d * Math.sign(body.z);
        body.x -= nx * (d - corner); body.z -= nz * (d - corner);
        const out = body.vx * nx + body.vz * nz;
        if (out > 0) { body.vx -= nx * out * (1 + restitution); body.vz -= nz * out * (1 + restitution); }
      }
    } else if (ax > maxX) {
      body.x = Math.sign(body.x) * maxX;
      if (body.vx * body.x > 0) body.vx *= -restitution;
    } else if (az > maxZ) {
      body.z = Math.sign(body.z) * maxZ;
      if (body.vz * body.z > 0) body.vz *= -restitution;
    }
  }

  postCollision(puck, oldX = puck.x, oldZ = puck.z, oldY = puck.y) {
    const dx = puck.x - oldX, dz = puck.z - oldZ, dy = puck.y - oldY;
    let first = null;
    // Swept point against a circle inflated by the puck's collision radius.
    // The axial coordinate is checked at impact, not at the end of the step.
    const circleTime = (a, b, da, db, radius) => {
      const c = a * a + b * b - radius * radius;
      if (c <= 0) return 0;
      const length2 = da * da + db * db;
      if (length2 < 1e-14) return null;
      const approach = a * da + b * db;
      if (approach >= 0) return null;
      const discriminant = approach * approach - length2 * c;
      if (discriminant < 0) return null;
      const t = (-approach - Math.sqrt(discriminant)) / length2;
      return t >= 0 && t <= 1 ? t : null;
    };
    const remember = hit => { if (!first || hit.t < first.t) first = hit; };
    for (const sign of [-1, 1]) {
      const gx = sign * GOAL_X;
      if (Math.min(oldX, puck.x) > gx + POST_R+PUCK_R || Math.max(oldX, puck.x) < gx - POST_R-PUCK_R) continue;
      for (const z of [-POST_Z, POST_Z]) {
        const t = circleTime(oldX - gx, oldZ - z, dx, dz, POST_R+PUCK_R);
        if (t === null || oldY + dy * t >= BAR_Y+POST_R+PUCK_H) continue;
        let nx = oldX + dx * t - gx, nz = oldZ + dz * t - z;
        const distance = hypot(nx, nz);
        if (distance > 1e-9) { nx /= distance; nz /= distance; }
        else { [nx, nz] = normalize(-puck.vx, -puck.vz); if (!nx && !nz) nx = -sign; }
        remember({t, x: gx + nx * (POST_R+PUCK_R), y: oldY + dy * t, z: z + nz * (POST_R+PUCK_R),
          nx, ny: 0, nz, restitution: .8, text: 'Штанга!'});
      }
      const candidates=[],x0=oldX-gx,y0=oldY-BAR_Y;
      const add=(t,nx,ny)=>{if(t>=0&&t<=1&&Math.abs(oldZ+dz*t)<=POST_Z&&dx*nx+dy*ny<0)candidates.push({t,nx,ny});};
      for(const side of [-1,1]){if(Math.abs(dx)>1e-12){const t=(side*(PUCK_R+POST_R)-x0)/dx;if(Math.abs(y0+dy*t)<=PUCK_H)add(t,side,0);}if(Math.abs(dy)>1e-12){const t=(side*(PUCK_H+POST_R)-y0)/dy;if(Math.abs(x0+dx*t)<=PUCK_R)add(t,0,side);}}
      for(const sx of [-1,1])for(const sy of [-1,1]){const t=circleTime(x0-sx*PUCK_R,y0-sy*PUCK_H,dx,dy,POST_R);if(t!==null){const x=x0+dx*t,y=y0+dy*t;if(x*sx>=PUCK_R-1e-9&&y*sy>=PUCK_H-1e-9){const nx=(x-sx*PUCK_R)/POST_R,ny=(y-sy*PUCK_H)/POST_R;add(t,nx,ny);}}}
      candidates.sort((a,b)=>a.t-b.t);if(candidates.length){const hit=candidates[0];remember({...hit,x:oldX+dx*hit.t,y:oldY+dy*hit.t,z:oldZ+dz*hit.t,nz:0,restitution:.72,bar:true,text:'Перекладина!'});}
    }
    return first;
  }

  netCollision(body,radius,oldX=body.x,oldZ=body.z,oldY=body.y) {
    return 'y' in body?collidePuckGoalNet(body,radius,oldX,oldZ,oldY):collidePlayerGoal(body,body.goalie?Math.min(radius,.28):radius,oldX,oldZ);
  }

  detectGoal(oldX, oldZ, oldY) {
    if(this.state.shootout?.phase==='result'||this.state.puck.goalNet)return false;
    const s = this.state, p = s.puck;
    if(this.onRuling&&!s.shootout&&s.phase==='playing'&&Math.abs(p.x)>GOAL_X-.09&&
       Math.abs(p.x)<GOAL_X+PUCK_R&&Math.abs(p.z)<=GOAL_WIDTH-PUCK_R&&p.y<=GOAL_HEIGHT-PUCK_H){
      const dir=Math.sign(p.x);
      this.onRuling('near',{dir,line:dir*GOAL_X,x:p.x,y:p.y,z:p.z,margin:Math.abs(p.x)-GOAL_X-PUCK_R});
    }
    for (const sign of [-1, 1]) {
      if (oldX * sign >= GOAL_X+PUCK_R || p.x * sign < GOAL_X+PUCK_R || p.vx * sign <= 0) continue;
      const t = (sign * (GOAL_X+PUCK_R) - oldX) / (p.x - oldX);
      const crossingZ = oldZ + (p.z - oldZ) * t;
      const crossingY = oldY + (p.y - oldY) * t;
      if(s.shootout?.targetPractice&&s.shootout.currentShot&&s.shootout.shotReleased)s.shootout.currentShot.impact={z:crossingZ,y:crossingY};
      if (Math.abs(crossingZ) <= GOAL_WIDTH - PUCK_R && crossingY >= PUCK_H-1e-8 && crossingY <= GOAL_HEIGHT-PUCK_H) {
        const team = s.attack.RUS === sign ? 'RUS' : 'CAN';
        if(s.shootout?.targetPractice){
          const practice=s.shootout,hit=team===s.playerTeam&&practice.shotReleased?targetAt(crossingZ,crossingY):null;
          if(practice.currentShot)practice.currentShot.hitId=hit?.id??null;
          if(hit&&!practice.targetsHit.includes(hit.id))practice.targetsHit.push(hit.id);
          if(hit){p.x=sign*(GOAL_X+PUCK_R-.0001);p.z=crossingZ;p.y=crossingY;p.vx=-sign*Math.abs(p.vx)*.3;p.vz*=.6;p.vy*=.6;p.goalNet=null;}
          else p.goalNet=sign;
          completeShootoutAttempt(this,hit?'goal':'miss',hit?'МИШЕНЬ ПОРАЖЕНА':'МИМО МИШЕНИ');
          this.emit(hit?'target-hit':'shootout-miss',hit?'Мишень поражена':'Мимо мишени',team);return true;
        }
        if (s.delayedOffside === team || this.offsideShotTeam === team) {
          this.whistle('offside', 'Положение вне игры • гол не засчитан', {x: sign * RINK.neutralFaceoffX, z: Math.sign(crossingZ || 1) * RINK.faceoffZ}, team);
          return true;
        }
        if(!s.shootout)this.onRuling?.('goal',{team,dir:sign,line:sign*GOAL_X,x:sign*(GOAL_X+PUCK_R),y:crossingY,z:crossingZ,margin:0});
        p.goalNet=sign;
        if(!s.shootout||team===s.playerTeam)this.goalieShotStats.goal({team,goalie:s.players.find(q=>q.goalie&&q.team!==team),point:{x:sign*(GOAL_X+PUCK_R),y:crossingY,z:crossingZ},time:this.elapsed});
        this.scoreGoal(team);
        return true;
      }
    }
    return false;
  }

  scoreGoal(team) {
    const s = this.state;
    if (s.phase !== 'playing') return;
    if(s.shootout){
      if(team!==s.playerTeam){if(completeShootoutAttempt(this,'miss','НЕ ТЕ ВОРОТА'))this.emit('shootout-miss','Попытка завершена',s.playerTeam);return;}
      if(!completeShootoutAttempt(this,'goal','ГОЛ'))return;
      this.prepareGoalieGoalReaction(team);
      this.noteGoalieGoal(team);
      s.score[team]++;s.scorer=this.player(s.shootout.shooterId)?.lastName||'';s.puck.owner=null;
      this.emit('goal',s.scorer?`ГОЛ! ${s.scorer}`:'ГОЛ!',team);return;
    }
    if(s.delayedPenalty){
      const delayed=s.delayedPenalty;
      if(delayed.team!==team){this.restoreDelayedGoalie();s.delayedPenalty=null;}
      else this.finishDelayedPenalty(false);
    }
    this.cancelAllActions();
    this.prepareGoalieGoalReaction(team);
    this.noteGoalieGoal(team);
    s.score[team]++;
    const opponent = other(team);
    if (this.skaterCount(team) > this.skaterCount(opponent)) {
      const minor = s.penalties.find(p => p.team === opponent && !p.waiting);
      if (minor) this.expirePenalty(minor.id, false);
    }
    const scorer = this.player(this.lastTouch);
    const name = scorer?.team === team ? (scorer.lastName || scorer.name) : '';
    s.scorer = name;
    s.phase = 'goal'; s.phaseTimer = 3.1;
    for(const p of s.players)if(!p.goalie){
          p.skateDrive=0;p.skateBrake=0;this.skatingStates.reset(p);}
    s.puck.owner = null;
    s.puck.vx *= .12; s.puck.vz *= .12;
    beginGoalCelebration(s,{team,scorerId:scorer?.team===team?scorer.id:null,roster:this.allPlayers});
    this.emit('goal', name ? `ГОЛ! ${name}` : 'ГОЛ!', team);
    if (s.period >= 4) { s.winner = team; s.phaseTimer = 3.6; }
  }

  noteGoalieSave(goalie,contactKind=null){
    contact69(goalie,this.state.puck,contactKind==='stick');
    const shot=this.shotContext;
    if(this.shotTeam&&shot&&this.elapsed-shot.releasedAt<6)recordGoalieSave(goalie,shot);
    const active=this.goalieShotStats.active;
    if(active&&!active.result&&active.team!==goalie.team&&this.elapsed-active.releasedAt<6){
      const dir=this.state.attack[goalie.team],goalX=-dir*GOAL_X;
      const prediction=predictGoaliePuck(this.state.puck,{goalX,dir,rink:RINK,postCollision:(...a)=>this.postCollision(...a),netCollision:(...a)=>this.netCollision(...a),rinkCollision:(...a)=>this.rinkCollision(...a)});
      this.goalieShotStats.save({goalie,contact:this.state.puck,contactKind,projected:prediction.goal,time:this.elapsed});
    }
  }

  noteGoalieGoal(scoringTeam){
    const goalie=this.state.players.find(p=>p.goalie&&p.team!==scoringTeam);
    if(!goalie)return; // Empty net: do not punish a goalie on the bench.
    const shot=this.shotContext;
    recordGoalieGoal(goalie,shot&&shot.team===scoringTeam&&this.elapsed-shot.releasedAt<6?shot:null);
  }

  endPeriod() {
    const s = this.state;
    if(s.shootout){updateShootoutAttempt(this);return;}
    if(s.delayedPenalty)this.finishDelayedPenalty(false);
    this.cancelAllActions();
    s.goaliePossession=null;
    for(const p of s.players)if(!p.goalie){
          p.skateDrive=0;p.skateBrake=0;this.skatingStates.reset(p);}
    if (s.period < 3) {
      s.phase = 'intermission'; s.phaseTimer = 3.5;
      this.emit('period', `Перерыв • завершён ${s.period}-й период`);
    } else if (s.score.RUS !== s.score.CAN) {
      s.winner = s.score.RUS > s.score.CAN ? 'RUS' : 'CAN';
      s.phase = 'finished'; s.phaseTimer = 0;
      this.emit('final', 'Матч окончен', s.winner);
    } else {
      s.phase = 'intermission'; s.phaseTimer = 3.5;
      this.emit('overtime', s.period === 3 ? 'Овертайм • до первой шайбы' : 'Овертайм продолжается');
    }
  }

  skipGoalCelebration() {
    if(this.state.phase!=='goal'||!skipGoalCelebration(this.state))return false;
    this.advancePhase();
    return true;
  }

  advancePhase() {
    const s = this.state;
    if(s.phase==='penaltyStop'&&s.penaltyTransit.length)return;
    if(s.phase==='goalieStop'||s.phase==='penaltyStop'){
      const fromBox=s.phase==='penaltyStop';
      this.startFaceoff(this.faceoffPoint);
      s.phaseTimer=3.2;
      this.configureFaceoff(s.phaseTimer);
      if(fromBox)s.faceoff.afterPenalty=true;
    }else if (s.phase === 'goal') {
      clearGoalCelebration(s);
      if (s.winner) {
        s.phase = 'finished'; s.phaseTimer = 0;
        this.emit('final', 'Победа в овертайме!', s.winner);
      } else if (s.timeLeft <= 0) this.endPeriod();
      else this.startFaceoff({x: 0, z: 0});
    } else if (s.phase === 'intermission') {
      // Playoff rules: each tied overtime is another full 20-minute period,
      // using the same selected time compression and changing ends again.
      s.period++;
      s.attack.RUS = s.period % 2 ? 1 : -1;
      s.attack.CAN = -s.attack.RUS;
      s.timeLeft = this.periodSeconds;
      this.startFaceoff({x: 0, z: 0});
    } else if (s.phase === 'faceoff') {
      if(s.penaltyTransit.length)return;
      s.phase = 'playing'; s.phaseTimer = 0;
      for(const p of s.players)p.faceoffReady=false;
      // The initial draw favours the player slightly and subsequent draws are balanced.
      const team = s.cpuMatch ? (this.random() < .5 ? 'RUS' : 'CAN') : (this.random() < .55 ? s.playerTeam : other(s.playerTeam));
      const center = s.players.find(p => p.team === team && !p.goalie && p.position === 'C') || s.players.find(p => p.team === team && !p.goalie);
      if(center){
        // The draw begins on the dot. A short real impulse brings it toward the
        // winner's blade instead of teleporting from the referee to possession.
        s.puck.owner=null;s.puck.y=PUCK_H;s.puck.vy=0;
        s.puck.vx=-s.attack[team]*3.2;s.puck.vz=0;
        this.lastTouch=center.id;this.lastShooter=null;this.shotAge=0;
        this.receiveLock=.08;this.receptionTeam=team;
      }
      if(s.faceoff){
        s.faceoff.active=false;s.faceoff.released=true;s.faceoff.elapsed=s.faceoff.duration;
        s.faceoff.winnerId=center?.id||null;s.faceoff.clockAtContact=s.timeLeft;
        for(const p of s.players)if(p.action==='faceoff')p.drawWon=p===center;
      }
      this.emit('play', s.period >= 4 ? 'До первой шайбы' : 'Шайба в игре');
    }
  }

  skaterCount(team) { return this.state.players.filter(p => p.team === team && !p.goalie).length; }

  syncBench() {
    const active = new Set(this.state.players.map(p => p.id));
    this.state.bench = this.allPlayers.filter(p => !active.has(p.id));
  }

  penalized(id) { return this.state.penalties.some(p => p.playerId === id); }

  signalPenalty(player,reason='Помеха игроку'){
    const s=this.state;if(!player||this.penalized(player.id)||s.delayedPenalty)return;
    if(this.player(s.puck.owner)?.team===player.team){this.assessPenalty(player,reason);return;}
    this.icing=null;this.noChangeTeam=null;
    const beneficiary=other(player.team),goalie=s.players.find(p=>p.team===beneficiary&&p.goalie);
    s.delayedPenalty={playerId:player.id,team:player.team,reason,goalieId:null,extraId:null,
      leavingId:goalie&&goalie.id!==s.puck.owner?goalie.id:null,elapsed:0,gate:0};
    this.emit('delayed-penalty','Отложенное удаление • судья поднял руку',player.team);
  }

  skateToGate(g,dt){
    const target=BENCH_LAYOUT[g.team],dx=target.x-g.x,dz=BENCH_LAYOUT.gateZ-g.z;
    const d=Math.max(.001,hypot(dx,dz)),speed=Math.min(7.7,d*4,hypot(g.vx,g.vz)+dt*7);
    g.drawSet=0;g.goalieReady=0;g.saveCaught=false;g.goalieSaveDrop=0;g.action='skate';g.actionTimer=0;
    g.vx=dx/d*speed;g.vz=dz/d*speed;g.skateDrive=1;
    const turn=Math.atan2(dz,dx)-g.heading;
    g.heading+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-5*dt,5*dt);
  }

  updateDelayedChange(dt){
    const s=this.state,d=s.delayedPenalty;if(!d)return;
    d.elapsed+=dt;
    if(d.extraId){d.seatedFor+=dt;d.gate=clamp(2.6-d.seatedFor*2,0,1);return;}
    const g=s.players.find(q=>q.goalie&&q.team!==d.team);
    if(!g||s.puck.owner===g.id){d.leavingId=null;return;}
    d.leavingId=g.id;
    const gate=BENCH_LAYOUT[g.team],distance=hypot(gate.x-g.x,BENCH_LAYOUT.gateZ-g.z);
    d.gate=clamp((7-distance)/4,0,1);
    if(distance>.28)return;
    const extra=s.bench.find(q=>q.team===g.team&&!q.goalie&&!this.penalized(q.id)&&!q.lineChangeId&&!q.injuryTimer);
    if(!extra)return;
    this.cancelAction(g.id);d.leavingId=null;d.goalieId=g.id;d.extraId=extra.id;d.seatedFor=0;
    Object.assign(extra,{index:5,x:gate.x,z:BENCH_LAYOUT.gateZ-.14,vx:0,vz:3,stun:0,action:'skate',actionTimer:0,heading:Math.PI/2,faceoffReady:false,skateDrive:1});
    s.players=s.players.filter(q=>q.id!==g.id);s.players.push(extra);
    this.skatingStates.reset(extra);this.syncBench();
    if(s.controlledId===g.id)s.controlledId=extra.id;
  }

  restoreDelayedGoalie(){
    const s=this.state,delay=s.delayedPenalty;if(!delay)return;
    const goalie=this.player(delay.goalieId),extra=this.player(delay.extraId);
    if(extra){this.cancelAction(extra.id);s.players=s.players.filter(p=>p.id!==extra.id);if(s.puck.owner===extra.id)s.puck.owner=null;}
    if(goalie&&!s.players.includes(goalie)){
      Object.assign(goalie,{x:BENCH_LAYOUT[goalie.team].x,z:BENCH_LAYOUT.gateZ,vx:0,vz:1,heading:Math.PI/2});
      s.players.push(goalie);
    }
    this.syncBench();
    if(!s.cpuMatch&&!s.players.some(p=>p.id===s.controlledId))s.controlledId=s.players.find(p=>p.team===s.playerTeam&&!p.goalie)?.id||null;
  }

  finishDelayedPenalty(whistle=true){
    const pending=this.state.delayedPenalty;if(!pending)return false;
    this.restoreDelayedGoalie();this.state.delayedPenalty=null;
    const player=this.player(pending.playerId);if(player)this.assessPenalty(player,pending.reason,{whistle});
    return true;
  }

  handlePuckTouch(player,controlled=false){
    if(controlled&&this.state.delayedPenalty?.team===player.team){this.finishDelayedPenalty();return true;}
    if(this.state.delayedPenalty){this.icing=null;return false;}
    if(this.icing){
      const icing=this.icing;this.icing=null;
      if(player.team!==icing.team&&icing.crossed&&!player.goalie){
        const dir=this.state.attack[icing.team];this.noChangeTeam=icing.team;
        this.whistle('icing','Проброс • смена запрещена',{x:-dir*RINK.endFaceoffX,z:Math.sign(this.state.puck.z||1)*RINK.faceoffZ},icing.team);return true;
      }
    }
    return false;
  }

  assessPenalty(player, reason = 'Помеха игроку', {whistle=true}={}) {
    const s = this.state;
    if (this.penalized(player.id)) return;
    const id = `${player.id}-${++this.eventId}`;
    const waiting = s.penalties.filter(p => p.team === player.team && !p.waiting).length >= 2;
    s.penalties.push({id, playerId: player.id, team: player.team,
      name: player.lastName || player.name, remaining: 120, duration: 120, type: reason, waiting});
    const gate=PENALTY_BOX[player.team],distance=hypot(gate.x-player.x,PENALTY_BOX.gateZ-player.z);
    const skater={...player,action:'skate',actionTimer:0,faceoffReady:false,stun:0,dekeRecovery:null,irVault:false,lineChangeId:null};
    if(!s.players.includes(player)){skater.x=BENCH_LAYOUT[player.team].x;skater.z=BENCH_LAYOUT.gateZ;}
    s.penaltyTransit.push({playerId:player.id,team:player.team,skater,fromX:skater.x,fromZ:skater.z,toX:gate.x,toZ:PENALTY_BOX.gateZ,elapsed:0,duration:Math.max(2.5,distance/5.6)});
    s.players = s.players.filter(p => p.id !== player.id);
    this.syncBench();
    this.balanceTeam(player.team);
    this.pendingChanges[player.team] = false;
    this.changePlans[player.team] = null;
    const point = {x: -s.attack[player.team] * RINK.endFaceoffX, z: Math.sign(player.z || 1) * RINK.faceoffZ};
    if(whistle){
      this.cancelAllActions();this.icing=null;this.faceoffPoint=point;
      s.phase='penaltyStop';s.phaseTimer=0;s.faceoff.active=false;s.goaliePossession=null;
      Object.assign(s.puck,{owner:null,vx:0,vy:0,vz:0,y:PUCK_H});
      this.emit('penalty', `${player.lastName || player.name} • 2 мин • ${reason}`,player.team);
    }
  }

  updatePenalties(dt) {
    for (const team of ['RUS', 'CAN']) {
      let active = 0;
      for (const penalty of this.state.penalties.filter(p => p.team === team)) {
        penalty.waiting = active >= 2;
        if (!penalty.waiting) { active++; penalty.remaining = Math.max(0, penalty.remaining - dt * this.clockScale); }
      }
    }
    for (const p of [...this.state.penalties]) if (p.remaining <= 0) this.expirePenalty(p.id, true);
  }

  expirePenalty(id, announce = true) {
    const s = this.state;
    const penalty = s.penalties.find(p => p.id === id);
    if (!penalty) return;
    s.penalties = s.penalties.filter(p => p.id !== id);
    // Fill the vacant clock slot immediately, including a goal stoppage.
    if(!penalty.waiting){
      const queued=s.penalties.find(p=>p.team===penalty.team&&p.waiting);
      if(queued)queued.waiting=false;
    }
    s.penaltyTransit=(s.penaltyTransit||[]).filter(t=>t.playerId!==penalty.playerId);
    this.balanceTeam(penalty.team, penalty.playerId);
    if (announce) this.emit('fullstrength', 'Игрок вернулся со скамейки штрафников', penalty.team);
  }

  balanceTeam(team, preferredId = null) {
    const s = this.state;
    const extra=!!(s.delayedPenalty?.goalieId&&s.delayedPenalty.team!==team);
    const target = 5 - Math.min(2, s.penalties.filter(p => p.team === team).length)+(extra?1:0);
    // A delayed offender can legally change lines before the whistle. His
    // penalty must still remove a skater from the current unit, not just an
    // already benched identity. Keep the controlled player where possible.
    while(this.skaterCount(team)>target){
      const candidates=s.players.filter(p=>p.team===team&&!p.goalie).sort((a,b)=>(a.id===s.controlledId)-(b.id===s.controlledId)||a.stamina-b.stamina);
      const p=candidates[0];if(!p)break;
      this.cancelAction(p.id);
      for(const change of s.lineChanges)if((change.playerOutId===p.id||change.playerInId===p.id)&&!['complete','cancelled'].includes(change.phase))this.cancelLineChange(change);
      s.players=s.players.filter(q=>q.id!==p.id);if(s.puck.owner===p.id)s.puck.owner=null;
    }
    while (this.skaterCount(team) < target) {
      const available = this.allPlayers.filter(p => p.team === team && !p.goalie && !this.penalized(p.id) && !s.players.includes(p));
      available.sort((a, b) => (b.id === preferredId ? 100 : b.stamina) - (a.id === preferredId ? 100 : a.stamina));
      const p = available[0];
      if (!p) break;
      const occupied=new Set(s.players.filter(q=>q.team===team&&!q.goalie).map(q=>q.index));
      p.index = [0,1,2,3,4,5].find(index=>!occupied.has(index)) ?? this.skaterCount(team);
      p.x = 0; p.z = -11.6; p.vx = 0; p.vz = 0; p.stun = 0;
      p.heading = s.attack[team] > 0 ? 0 : Math.PI;
      s.players.push(p);
    }
    this.syncBench();
    if (!s.cpuMatch && !s.players.some(p => p.id === s.controlledId)) {
      const replacement = s.players.find(p => p.team === s.playerTeam && !p.goalie);
      s.controlledId = replacement?.id || null;
    }
  }

  markIcing(p, vx) {
    const dir = this.state.attack[p.team];
    this.icing = p.x * dir < 0 && vx * dir > 3 && this.skaterCount(p.team) >= this.skaterCount(other(p.team))
      ? {team: p.team, playerId: p.id, originX: p.x} : null;
  }

  observeIcingCrossing(oldX,newX,oldZ,oldY){
    if(!this.icing||this.icing.crossed)return;
    const dir=this.state.attack[this.icing.team];
    if(oldX*dir<GOAL_X&&newX*dir>=GOAL_X){
      this.icing.crossed=true;
      const p=this.state.puck,t=(dir*GOAL_X-oldX)/(newX-oldX);
      this.onRuling?.('icing',{...this.icing,dir,line:dir*GOAL_X,x:dir*GOAL_X,
        z:Number.isFinite(oldZ)?oldZ+t*(p.z-oldZ):p.z,y:Number.isFinite(oldY)?oldY+t*(p.y-oldY):p.y});
    }
  }

  updateRules(previousPuckX,previousPuckZ,priorSkates) {
    const s = this.state, puck = s.puck;
    const owner = this.player(puck.owner);
    for (const team of ['RUS', 'CAN']) {
      const dir = s.attack[team];
      if (this.offsideShotTeam === team && puck.x * dir <= RINK.blueLineX) this.offsideShotTeam = null;
      const entry=offsideAtEntry(s,team,previousPuckX,previousPuckZ,priorSkates);
      if (entry && (!owner || owner.team === team)) {
        this.onRuling?.('offside',entry);
        if (owner?.team === team) {
          this.whistle('offside', 'Положение вне игры', {x: dir * RINK.neutralFaceoffX, z: Math.sign(puck.z || 1) * RINK.faceoffZ}, team);
          return;
        }
        if (this.lastTouch && this.player(this.lastTouch)?.team === team) {
          s.delayedOffside = team;
          // A shot entering during delayed offside cannot score even after tag-up.
          // A subsequent controlled possession creates a new play and clears this latch.
          this.offsideShotTeam = team;
          this.emit('delayed-offside', 'Отложенный офсайд • выйдите из зоны', team);
        }
      }
      if (s.delayedOffside === team) {
        const stillOffside = s.players.some(p => p.team === team && !p.goalie &&
          (p.edge34?.weight47?.feet?entryRunner(p,dir).x:p.x)*dir>RINK.blueLineX);
        if (puck.x * dir < RINK.blueLineX || !stillOffside || owner?.team === other(team)) {
          s.delayedOffside = null;
          if (puck.x * dir < RINK.blueLineX || owner?.team === other(team)) this.offsideShotTeam = null;
        }
        else if (owner?.team === team) {
          this.whistle('offside', 'Положение вне игры', {x: dir * RINK.neutralFaceoffX, z: Math.sign(puck.z || 1) * RINK.faceoffZ}, team);
          return;
        }
      }
    }
    if(this.icing&&!puck.owner)this.observeIcingCrossing(previousPuckX,puck.x);
  }

  whistle(type, text, point, team) {
    if(this.state.delayedPenalty&&type!=='penalty'){
      this.icing=null;
      if(type==='offside'&&this.state.puck.owner===null&&Math.abs(this.state.puck.x)>=GOAL_X){
        const q=this.state.puck;q.x=Math.sign(q.x)*(GOAL_X-.15);q.vx=-Math.sign(q.x)*3;
      }
      return;
    }
    this.startFaceoff(point);
    this.state.phaseTimer = 3.2;
    this.configureFaceoff(3.2);
    this.emit(type, text, team);
  }

  plannedUnit(team, line) {
    const source = this.rosters[team];
    const all = this.allPlayers.filter(p => p.team === team && !p.goalie && !this.penalized(p.id));
    const count = 5 - Math.min(2, this.state.penalties.filter(p => p.team === team).length);
    const forwardIds = source.lines?.[(line - 1) % source.lines.length] || all.filter(p => p.position !== 'D' && (p.line || 1) === line).map(p => p.id);
    const defenseIds = source.defensePairs?.[(line - 1) % source.defensePairs.length] || all.filter(p => p.position === 'D' && (p.line || 1) === ((line - 1) % 3 + 1)).map(p => p.id);
    const chosen = [];
    const add = (list, n, defense) => {
      const preferred = list.map(id => this.player(id)).filter(p => p && !this.penalized(p.id));
      const candidates = all.filter(p => (p.position === 'D') === defense && !preferred.includes(p)).sort((a, b) => b.stamina - a.stamina);
      chosen.push(...[...preferred, ...candidates].filter(p => !chosen.includes(p)).slice(0, n));
    };
    add(forwardIds, Math.max(1, count - 2), false);
    add(defenseIds, Math.min(2, count - chosen.length), true);
    for (const p of all) { if (chosen.length >= count) break; if (!chosen.includes(p)) chosen.push(p); }
    return chosen.map(p => p.id);
  }

  updateLineChanges(dt) {
    const s=this.state;s.lineChangeTime=this.elapsed;
    s.lineChanges=s.lineChanges.filter(change=>!['complete','cancelled'].includes(change.phase)||this.elapsed-(change.end??this.elapsed)<1.5);
    for(const change of s.lineChanges){
      if(change.phase==='vault'||change.phase==='enter'){
        const age=this.elapsed-change.phaseStart;
        if(age>=change.duration){
          if(change.phase==='vault'){change.phase='enter';change.phaseStart+=change.duration;change.duration=.65;change.progress=clamp((this.elapsed-change.phaseStart)/change.duration,0,1);}
          else {change.phase='complete';change.end=this.elapsed;change.progress=1;}
        }else change.progress=clamp(age/change.duration,0,1);
      }
    }
    for (const team of ['RUS', 'CAN']) {
      this.shiftAge[team] += dt;
      const skaters = this.state.players.filter(p => p.team === team && !p.goalie);
      for (const p of skaters) p.stamina = Math.max(.05, p.stamina - dt * .001);
      if (this.shiftAge[team] > 24 && !this.pendingChanges[team] && this.allPlayers.filter(p => p.team === team && !p.goalie).length > 5) {
        this.pendingChanges[team] = true;
        const next = this.state.lines[team] % 4 + 1;
        this.changePlans[team] = {line:next,desired:this.plannedUnit(team,next),stage:'forwards'};
      }
      if (this.pendingChanges[team]) this.changeLines(team, false);
    }
  }

  lineChangeGate(team){return {x:team==='RUS'?-8:8,z:-RINK.halfWidth+.55};}

  cancelLineChange(change){if(['vault','enter'].includes(change.phase)){const incoming=this.player(change.playerInId);if(incoming){incoming.benchVaultUntil=0;incoming.shiftEntryUntil=0;}}change.phase='cancelled';change.progress=1;change.end=this.elapsed;const p=this.player(change.playerOutId);if(p)p.lineChangeId=null;}

  swapLinePlayer(outgoing,incoming,{stoppage=false,change=null}={}){
    const s=this.state,index=s.players.indexOf(outgoing);if(index<0||s.players.includes(incoming)||(!stoppage&&s.puck.owner===outgoing.id))return false;
    this.cancelAction(outgoing.id);this.cancelAction(incoming.id);
    incoming.index=outgoing.index;incoming.x=outgoing.x;incoming.z=outgoing.z;
    incoming.vx=0;incoming.vz=0;incoming.stun=0;incoming.cooldown=0;incoming.possessionTime=0;
    incoming.heading=stoppage?(s.attack[incoming.team]>0?0:Math.PI):Math.PI/2;
    incoming.newShift=true;incoming.action=stoppage?'idle':'skate';incoming.actionTimer=0;
    incoming.actionDuration=0;incoming.actionContact=0;incoming.actionReleased=false;incoming.shotCharge=0;
    incoming.benchVaultUntil=stoppage?0:this.elapsed+.85;
    incoming.shiftEntryUntil=stoppage?0:incoming.benchVaultUntil+.65;
    outgoing.vx=0;outgoing.vz=0;outgoing.lineChangeId=null;outgoing.newShift=false;
    for(const p of [outgoing,incoming]){p.skateDrive=0;p.skateBrake=0;this.skatingStates.reset(p);}
    s.players[index]=incoming;
    // Track the temporary extra-attacker slot through substitutions so the
    // eventual goalie return removes the player currently filling that slot.
    if(s.delayedPenalty?.extraId===outgoing.id)s.delayedPenalty.extraId=incoming.id;
    if(s.controlledId===outgoing.id){const cover=stoppage?incoming:s.players.find(q=>q.team===incoming.team&&!q.goalie&&!this.isVaulting(q)&&!q.lineChangeId);s.controlledId=cover?.id||null;}
    if(change){change.phase='vault';change.phaseStart=this.elapsed;change.duration=.85;change.progress=0;change.entryPosition={x:incoming.x,z:incoming.z};}
    this.syncBench();return true;
  }

  changeLines(team, stoppage) {
    const s = this.state;
    if (this.noChangeTeam === team || (this.shiftAge[team] < 12 && !this.pendingChanges[team])) return;
    if (this.allPlayers.filter(p => p.team === team && !p.goalie).length <= 5) return;
    if(!stoppage)this.pendingChanges[team]=true;
    const nextLine = s.lines[team] % 4 + 1;
    if (!this.changePlans[team]) this.changePlans[team] = {line:nextLine,desired:this.plannedUnit(team,nextLine),stage:'forwards'};
    const plan=this.changePlans[team],desired=plan.desired;
    let changed = false;
    const outgoing=()=>s.players.filter(p=>p.team===team&&!p.goalie&&!desired.includes(p.id));
    const candidates=()=>desired.map(id=>this.player(id)).filter(p=>p&&!s.players.includes(p)&&!this.penalized(p.id));
    if(stoppage){
      for(const change of s.lineChanges.filter(c=>c.team===team&&c.phase==='exit'))this.cancelLineChange(change);
      for(const p of outgoing()){
        const available=candidates(),incoming=available.find(q=>q.position===p.position)||available.find(q=>(q.position==='D')===(p.position==='D'))||available[0];
        if(incoming)changed=this.swapLinePlayer(p,incoming,{stoppage:true})||changed;
      }
    }else{
      const gate=this.lineChangeGate(team),owner=this.player(s.puck.owner),dir=s.attack[team];
      const danger=s.puck.x*dir<-5&&owner?.team!==team;
      const records=s.lineChanges.filter(c=>c.team===team&&c.phase==='exit');
      for(const change of records){
        const p=this.player(change.playerOutId),incoming=this.player(change.playerInId);
        if(!p||!s.players.includes(p)||s.puck.owner===p.id||!incoming||this.penalized(incoming.id)){this.cancelLineChange(change);continue;}
        change.suspended=danger;
        const distance=hypot(p.x-gate.x,p.z-gate.z);change.progress=clamp(1-distance/Math.max(.01,change.initialDistance),0,.99);
        // A replacement inherits the outgoing capsule's exact position. The
        // normal skater collision radius is .76m; do not deadlock two legal
        // shoulder-to-shoulder exits by demanding a larger gap at the gate.
        const blocked=s.players.some(q=>q!==p&&!this.isVaulting(q)&&hypot(q.x-p.x,q.z-p.z)<.72);
        if(!danger&&distance<.55&&!blocked&&hypot(s.puck.x-p.x,s.puck.z-p.z)>2.5)changed=this.swapLinePlayer(p,incoming,{change})||changed;
      }
      if(!danger){
        const forwardMissing=outgoing().some(p=>p.position!=='D');plan.stage=forwardMissing?'forwards':'defense';
        const defense=plan.stage==='defense',exiting=s.lineChanges.filter(c=>c.team===team&&c.phase==='exit'),busy=s.lineChanges.filter(c=>c.team===team&&['exit','vault','enter'].includes(c.phase));
        const freshForwards=s.players.filter(p=>p.team===team&&!p.goalie&&p.position!=='D'&&desired.includes(p.id)&&p.z>-10);
        const defenseSafe=!defense||(freshForwards.length>=Math.min(2,desired.filter(id=>this.player(id)?.position!=='D').length)&&(owner?.team===team||s.puck.x*dir>RINK.blueLineX));
        const limit=defense?1:2;
        if(defenseSafe&&busy.length<limit){
          const waiting=outgoing().filter(p=>(p.position==='D')===defense&&!exiting.some(c=>c.playerOutId===p.id)&&s.puck.owner!==p.id&&p.stun<=0&&!this.pendingActions.has(p.id)).sort((a,b)=>a.stamina-b.stamina||hypot(a.x-gate.x,a.z-gate.z)-hypot(b.x-gate.x,b.z-gate.z));
          for(const p of waiting.slice(0,limit-busy.length)){
            const reserved=new Set(s.lineChanges.filter(c=>c.team===team&&c.phase==='exit').map(c=>c.playerInId)),available=candidates().filter(q=>!reserved.has(q.id)),incoming=available.find(q=>q.position===p.position)||available.find(q=>(q.position==='D')===defense);if(!incoming)continue;
            const distance=hypot(p.x-gate.x,p.z-gate.z),id=`line-${team}-${p.id}-${++this.eventId}`;
            const change={id,team,playerOutId:p.id,playerInId:incoming.id,start:this.elapsed,phaseStart:this.elapsed,duration:Math.max(.35,distance/4.5),phase:'exit',role:defense?'defense':'forward',benchSide:-1,exitPosition:{...gate},entryPosition:{...gate},initialDistance:distance,progress:0,suspended:false};
            s.lineChanges.push(change);p.lineChangeId=id;this.cancelAction(p.id);
            if(s.controlledId===p.id){const cover=s.players.filter(q=>q.team===team&&!q.goalie&&q!==p&&!s.lineChanges.some(c=>c.playerOutId===q.id&&c.phase==='exit')).sort((a,b)=>this.distanceToPuck(a)-this.distanceToPuck(b))[0];if(cover)s.controlledId=cover.id;}
          }
        }
      }
    }
    if (desired.every(id => s.players.some(p => p.id === id))) {
      s.lines[team] = plan.line;
      this.shiftAge[team] = 0; this.pendingChanges[team] = false; this.changePlans[team] = null;
      for (const p of s.players.filter(p => p.team === team)) p.newShift = false;
      if (changed && !stoppage) this.emit('linechange', `${plan.line}-е звено на льду`, team);
    }
    if (changed) this.syncBench();
  }

  startFaceoff(point = {x: 0, z: 0}) {
    this.cancelAllActions();
    this.state.lineChangeTime=this.elapsed;
    for(const change of this.state.lineChanges)if(!['complete','cancelled'].includes(change.phase)){this.cancelLineChange(change);}
    this.state.phase = 'faceoff'; this.state.phaseTimer = this.state.cpuMatch?1.12:2.1;
    this.faceoffPoint = point;
    this.changeLines('RUS', true);
    this.changeLines('CAN', true);
    this.noChangeTeam = null;
    this.placeFaceoff();
    this.emit('faceoff', 'Вбрасывание');
  }

  placeFaceoff() {
    clearGoalCelebration(this.state);
    this.passContext=null;
    this.screenPlay=null;
    this.goalieGoalReaction=null;
    this.goalieShotStats.clearActive();
    const s = this.state;
    s.puck.goalNet=null;
    s.goaliePossession=null;
    for (const team of ['RUS', 'CAN']) {
      const dir = s.attack[team];
      const skaters = s.players.filter(p => p.team === team && !p.goalie);
      const center = skaters.find(p => p.position === 'C') || skaters[0];
      let wing = 0;
      for (const p of s.players.filter(q => q.team === team)) {
        this.situationalSkills.endControl(p);this.situationalSkills.end(p,'steel_balance');p.skillReboundUntil=0;p.skillBraceUntil=0;p.skillReceivedAt=undefined;p.skillMotion=null;p.stickShift=0;p.skillPreviousShift=0;p.dekeRecovery=null;p.aiWindupUntil=null;
        if (p.goalie) { p.x = -dir * 24.9; p.z = 0; }
        else if (p === center) { p.x = this.faceoffPoint.x - dir * .95; p.z = this.faceoffPoint.z; }
        else {
          const slots = [[-2.8, -5.5], [-2.8, 5.5], [-8.8, -4.1], [-8.8, 4.1]];
          const spot = slots[wing++] || [-8, 0];
          p.x = clamp(this.faceoffPoint.x + dir * spot[0], -24, 24);
          p.z = clamp(this.faceoffPoint.z + spot[1] * .68, -10.8, 10.8);
        }
        p.vx = 0; p.vz = 0; p.heading = dir === 1 ? 0 : Math.PI; p.gazeYaw=p.heading;
        if(!p.goalie){
          p.faceoffReady=true;p.drawRole=p===center?'C':p.position==='D'?'D':'W';
          p.drawLoad=0;p.drawWon=undefined;p.gazeYaw=Math.atan2(this.faceoffPoint.z-p.z,this.faceoffPoint.x-p.x);
          delete p.drawLoss56;
          p.heading+=.68*Math.atan2(Math.sin(p.gazeYaw-p.heading),Math.cos(p.gazeYaw-p.heading));
          if(!p.ir40||p.motion33)p.gazeYaw=p.heading;
          p.skateDrive=0;p.skateBrake=0;this.skatingStates.reset(p);}
        p.stun = 0; p.cooldown = 0; p.action = 'idle'; p.actionTimer = 0;
        p.actionDuration=0;p.actionContact=0;p.actionReleased=false;p.shotCharge=0;
        if(p.goalie){p.keeper68=null;p.saveCaught=false;p.saveAnticipating=false;p.freezeRemaining=0;p.saveType=null;p.goalieReady=0;p.goalieSet=0;p.goalieShotCue=false;p.goalieSaveDrop=0;p.goalieSaveCommit=0;p.goalieIncoming=null;p.goalieLastSeen=null;p.goalieLastSeenAt=undefined;p.goaliePostBlend=0;p.goaliePostSide=0;p.goaliePostLocalSide=0;p.goaliePostTransition=false;p.goaliePostSeal=false;p.goaliePostTarget=null;p.goalieStickTimer=0;p.goalieThreat='slot';p.goalieLateralReach=0;p.goalieLateralHold=0;p.goalieLateralPhase='idle';p.goalieLateralObserved=null;p.goalieLateralSpeed=0;p.goalieLateralRead=0;this.goaliePredictionCache?.delete(p.id);}
        if(p.goalie){
          p.coverRequested=false;p.coverLow=false;p.coverKind=null;
          const depth=Math.abs(this.faceoffPoint.x+dir*GOAL_X);
          p.z=clamp(this.faceoffPoint.z*1.1/Math.max(4,depth),-.57,.57);
          p.x=-dir*(GOAL_X-(depth<11?.91:1.10));
          p.heading=p.gazeYaw=Math.atan2(this.faceoffPoint.z-p.z,this.faceoffPoint.x-p.x);
          p.drawSet=.84;p.lookTarget={...this.faceoffPoint,y:1};
        }
        if(p.motion33)restart33(p);
        p.soloRun=null;p.possessionTime = 0; p.stamina = Math.min(1, p.stamina + .24);
      }
      if (!s.cpuMatch && team === s.playerTeam) s.controlledId = center?.id;
    }
    Object.assign(s.puck, {x: this.faceoffPoint.x, z: this.faceoffPoint.z, y: PUCK_H, vx: 0, vz: 0, vy: 0, owner: null});
    this.receiveLock = 0;
    this.lastShooter = null;
    this.shotTeam = null;
    this.receptionTeam = null;
    this.charge = 0;
    this.icing = null;
    s.delayedOffside = null;
    this.offsideShotTeam = null;
    this.configureFaceoff(s.phaseTimer);
  }

  configureFaceoff(duration) {
    const s=this.state,handHeight=1.08,fallTime=Math.sqrt(2*(handHeight-PUCK_H)/9.81);
    s.faceoff={...this.faceoffPoint,elapsed:0,duration,dropTime:duration-fallTime,
      contactTime:duration,handHeight,active:true,released:false,winnerId:null};
    s.puck.y=handHeight;
  }

  updateFaceoff() {
    const s=this.state,f=s.faceoff;
    if(!f)return;
    f.elapsed=clamp(f.duration-Math.max(0,s.phaseTimer),0,f.duration);
    const falling=Math.max(0,f.elapsed-f.dropTime);
    s.puck.x=f.x;s.puck.z=f.z;s.puck.owner=null;
    s.puck.y=Math.max(PUCK_H,f.handHeight-4.905*falling*falling);
    s.puck.vx=0;s.puck.vz=0;s.puck.vy=falling>0?-9.81*falling:0;
    for(const g of s.players)if(g.goalie){
      g.drawSet=.84+.16*Math.min(1,f.elapsed/Math.max(.1,f.dropTime));
      g.lookTarget={x:f.x,y:s.puck.y,z:f.z};
      g.heading=g.gazeYaw=Math.atan2(f.z-g.z,f.x-g.x);
    }
    for(const p of s.players)if(!p.goalie){
      p.drawLoad=clamp(.17*Math.sin(f.elapsed*4+p.number)+f.elapsed/Math.max(.1,f.dropTime),0,1);
      if(!p.ir40||p.motion33){
        const gaze=Math.atan2(f.z-p.z,f.x-p.x),delta=gaze-p.heading;
        p.gazeYaw=p.heading+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-9*f.elapsed));
      }
    }
    const timing=ACTION_TIMING.faceoff,start=f.contactTime-timing.release;
    for(const team of['RUS','CAN']){
      const center=s.players.find(p=>p.team===team&&!p.goalie&&p.position==='C')||s.players.find(p=>p.team===team&&!p.goalie);
      if(!center)continue;
      center.faceoffReady=true;
      center.actionAimHeading=Math.atan2(f.z-center.z,f.x-center.x);
      if(f.elapsed>=start){
        center.action='faceoff';center.actionDuration=timing.duration;center.actionContact=timing.release;
        center.actionTimer=Math.max(0,timing.duration-(f.elapsed-start));center.actionReleased=f.elapsed>=f.contactTime;
      }
    }
  }
}


