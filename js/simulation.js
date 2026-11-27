const profileCatalog = globalThis.VirusProfiles;

// Statuses: S susceptible, E incubation, I contagious, R non-contagious recovery, N immune.
class Simulation {
  constructor(config={}) { this.reset(config); }
  reset(config={}) {
    this.config={population:1500,initial:8,immunity:0,mobility:5,vaxCoverage:0,...config};
    this.profile=profileCatalog[this.config.pathogen||'measles'];
    this.config.vaxInf=this.config.vaxInf??this.profile.vaccineInf*100; this.config.vaxSevere=this.config.vaxSevere??this.profile.vaccineSevere*100;
    this.config.vaxDelay=this.config.vaxDelay??this.profile.vaccineDelay; this.config.vaxWane=this.config.vaxWane??this.profile.vaccineDuration;
    this.config.immuneWane=this.config.immuneWane??this.profile.naturalImmunity;
    this.day=0;this.campaign=0;this.campaignTotal=0;this.campaignState='idle';this.cases=0;this.firstInfectionDay=null;this.severe=0;this.maxActive=0;this.peakDay=0;this.history=[];this.mutationEscape=0;this.currentStrain=0;this.variantEvents=[];
    this.people=[];
    for(let i=0;i<this.config.population;i++)this.people.push({x:Math.random(),y:Math.random(),vx:(Math.random()-.5)*.009,vy:(Math.random()-.5)*.009,status:'S',timer:0,everInfected:false,recoveredBefore:false,everSevere:false,severe:false,vaxStatus:'U',vaxStartDay:0,vaxReadyDay:0,vaccineUntil:0,infEff:0,severeEff:0,naturalHistory:[],vaccineHistory:[]});
    this.shuffle(this.people);
    const vaccinated=Math.round(this.people.length*this.config.vaxCoverage/100);
    for(let i=0;i<vaccinated;i++)this.vaccinate(this.people[i],false,true);
    const immune=Math.min(Math.round(this.people.length*this.config.immunity/100),this.people.length-vaccinated);
    for(let i=vaccinated;i<vaccinated+immune;i++){const p=this.people[i];if(p){p.status='N';p.recoveredBefore=true;this.addNaturalImmunity(p);}}
    this.shuffle(this.people);
    this.initialRequested=Math.min(this.people.length,Math.max(0,Math.floor(Number(this.config.initial)||0)));
    this.initialCases=this.selectInitialInfections(this.initialRequested);
    this.initialShortfall=this.initialCases.length<this.initialRequested;
    for(const p of this.initialCases)this.infect(p);
    this.maxActive=this.active;this.snapshot();
  }
  shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}}
  selectInitialInfections(requested){
    const count=Math.min(this.people.length,Math.max(0,Math.floor(Number(requested)||0))),pool=this.people.slice(),selected=[];
    for(let i=0;i<count;i++){
      const weights=pool.map(p=>{if(p.status!=='S'&&p.status!=='N')return 0;const susceptibility=this.infectionSusceptibility(p);return Number.isFinite(susceptibility)&&susceptibility>0?susceptibility:0;}),total=weights.reduce((sum,w)=>sum+w,0);
      let index;
      if(total<=0)break;
      let pick=Math.random()*total;index=weights.findIndex(weight=>(pick-=weight)<0);if(index<0)index=pool.length-1;
      selected.push(pool.splice(index,1)[0]);
    }
    return selected;
  }
  duration(kind,effect){
    const specific=kind==='vax'?(effect==='inf'?'vaxInfWane':'vaxSevereWane'):(effect==='inf'?'immuneInfWane':'immuneSevereWane');
    const legacy=kind==='vax'?'vaxWane':'immuneWane';
    // Explicit legacy test/config overrides apply to both arms; otherwise profile-specific durations may split.
    if(this.config[specific]!==undefined)return this.config[specific];
    if(this.config[legacy]!==undefined && this.config[legacy]!==this.profile[(kind==='vax'?'vaccineDuration':'naturalImmunity')])return this.config[legacy];
    return kind==='vax'?(effect==='inf'?(this.profile.vaccineInfDuration??this.profile.vaccineDuration):(this.profile.vaccineSevereDuration??this.profile.vaccineDuration)):(effect==='inf'?(this.profile.naturalInfDuration??this.profile.naturalImmunity):(this.profile.naturalSevereDuration??this.profile.naturalImmunity));
  }
  addRecord(list,record){list.push(record);}
  addNaturalImmunity(p){
    const dI=this.duration('immune','inf'),dS=this.duration('immune','severe');
    this.addRecord(p.naturalHistory,{strain:this.currentStrain,inf:this.profile.naturalInf,severe:this.profile.naturalSevere,ready:this.day,infUntil:dI===Infinity?Infinity:this.day+dI,severeUntil:dS===Infinity?Infinity:this.day+dS});
  }
  vaccinate(p,fromCampaign=false,prebuilt=false){
    p.vaxStatus=prebuilt?'W':'V';p.vaxStartDay=this.day-(prebuilt?this.config.vaxDelay:0);p.vaxReadyDay=this.day+(prebuilt?0:this.config.vaxDelay);
    p.infEff=this.config.vaxInf/100;p.severeEff=this.config.vaxSevere/100;
    const dI=this.duration('vax','inf'),dS=this.duration('vax','severe');
    this.addRecord(p.vaccineHistory,{strain:this.currentStrain,inf:p.infEff,severe:p.severeEff,start:this.day,ready:this.day+(prebuilt?0:this.config.vaxDelay),infUntil:dI===Infinity?Infinity:this.day+(prebuilt?0:this.config.vaxDelay)+dI,severeUntil:dS===Infinity?Infinity:this.day+(prebuilt?0:this.config.vaxDelay)+dS});
    p.vaccineUntil=Math.max(...p.vaccineHistory.map(x=>x.infUntil===Infinity?Number.MAX_VALUE:x.infUntil));if(fromCampaign)this.campaignTotal++;
  }
  strainSimilarity(a,b){const d=Math.abs(a-b);return [1,.6,.25,.1][Math.min(d,3)]??.1;}
  historyProtection(p,kind,effect){
    const list=kind==='vax'?p.vaccineHistory:p.naturalHistory;let remaining=1;
    for(const item of list){const until=effect==='inf'?item.infUntil:item.severeUntil;if(this.day>=until)continue;
      const duration=this.duration(kind,effect),start=item.ready??(until===Infinity?this.day:until-duration);let waning=1;
      const wanes=kind==='vax'?this.profile.vaccineWaning:(effect==='inf'&&this.profile.naturalInfWaning!==undefined?this.profile.naturalInfWaning:this.profile.naturalWaning);
      if(this.day<item.ready)waning=Math.max(0,(this.day-item.start)/Math.max(1,item.ready-item.start));
      else if(wanes&&duration!==Infinity)waning=Math.max(0,1-Math.max(0,this.day-item.ready)/Math.max(1,duration));
      const similarity=this.config.pathogen==='influenza'?this.strainSimilarity(item.strain,this.currentStrain):1;
      remaining*=1-(item[effect]||0)*similarity*waning;
    }
    return 1-remaining;
  }
  vaccineFactor(p){
    if(p.vaxStatus==='U'||p.vaxStatus==='D')return 0;
    const buildDuration=p.vaxReadyDay-p.vaxStartDay,build=buildDuration<=0?1:Math.max(0,Math.min(1,(this.day-p.vaxStartDay)/buildDuration));
    const duration=this.duration('vax','inf'),wane=this.profile.vaccineWaning&&duration!==Infinity?Math.max(0,1-Math.max(0,this.day-p.vaxReadyDay)/Math.max(1,duration)):1;
    return build*wane;
  }
  vaccineSevereFactor(p){
    if(p.vaxStatus==='U'||p.vaxStatus==='D')return 0;
    const buildDuration=p.vaxReadyDay-p.vaxStartDay,build=buildDuration<=0?1:Math.max(0,Math.min(1,(this.day-p.vaxStartDay)/buildDuration));
    const duration=this.duration('vax','severe'),wane=this.profile.vaccineWaning&&duration!==Infinity?Math.max(0,1-Math.max(0,this.day-p.vaxReadyDay)/Math.max(1,duration)):1;
    return build*wane;
  }
  vaccineProtection(p,effect='inf'){return this.historyProtection(p,'vax',effect);}
  naturalFactor(p,effect='inf'){return this.historyProtection(p,'natural',effect);}
  infectionSusceptibility(p){
    const natural=p.status==='N'?this.naturalFactor(p,'inf'):0,vaccine=this.vaccineProtection(p,'inf');
    const escape=this.config.pathogen==='covid'?this.mutationEscape:0;
    return (1-natural*(1-escape))*(1-vaccine*(1-escape));
  }
  introduceVariant(escape=.5){
    if(this.config.pathogen==='influenza'){
      if(this.currentStrain>=3)return false;
      this.currentStrain++;
      this.variantEvents.push({day:this.day,pathogen:this.config.pathogen,strain:this.currentStrain,escape:null});
      return true;
    }
    if(this.config.pathogen==='covid'){
      this.mutationEscape=Math.max(0,Math.min(.75,Number(escape)||0));
      this.variantEvents.push({day:this.day,pathogen:this.config.pathogen,strain:null,escape:this.mutationEscape});
      return true;
    }
    return false;
  }
  get everInfected(){return this.people.reduce((n,p)=>n+(p.everInfected?1:0),0);}
  infect(p){
    if(!p||(p.status!=='S'&&p.status!=='N')||!(this.infectionSusceptibility(p)>0))return false;
    if(this.firstInfectionDay===null)this.firstInfectionDay=this.day;
    const vax=this.vaccineProtection(p,'severe'),natural=this.naturalFactor(p,'severe');
    p.status='E';p.timer=this.day+this.profile.incubation;
    p.everInfected=true;p.severe=Math.random()<this.profile.severity*(1-Math.max(vax,natural));
    if(p.severe&&!p.everSevere){p.everSevere=true;this.severe++;}this.cases++;return true;
  }
  startCampaign(perDay){this.campaign=Math.max(0,Math.floor(perDay));this.campaignState=this.campaign>0?'running':'paused';}
  pauseCampaign(){this.campaign=0;this.campaignState='paused';}
  get counts(){const c={S:0,E:0,I:0,R:0,N:0};for(const p of this.people)c[p.status]++;return c;}
  get active(){const c=this.counts;return c.E+c.I;}
  get epidemicDuration(){return this.firstInfectionDay===null?0:this.day-this.firstInfectionDay;}
  get currentSevere(){let n=0;for(const p of this.people)if(p.severe&&(p.status==='E'||p.status==='I'))n++;return n;}
  step(){
    this.day++;
    for(const p of this.people){
      p.naturalHistory=p.naturalHistory.filter(r=>this.day<Math.max(r.infUntil,r.severeUntil));
      p.vaccineHistory=p.vaccineHistory.filter(r=>this.day<Math.max(r.infUntil,r.severeUntil));
      if(p.status==='N'&&this.naturalFactor(p,'inf')===0)p.status='S';
      if(p.vaxStatus==='V'&&this.day>=p.vaxReadyDay)p.vaxStatus='W';
      if((p.vaxStatus==='V'||p.vaxStatus==='W')&&this.vaccineFactor(p)===0)p.vaxStatus='D';
    }
    if(this.campaign){const eligible=this.people.filter(p=>p.vaxStatus==='U');this.shuffle(eligible);for(const p of eligible.slice(0,this.campaign))this.vaccinate(p,true);if(eligible.length<=this.campaign){this.campaign=0;this.campaignState='completed';}}
    const mobility=this.config.mobility/5,cell=.065,buckets=new Map();
    // Advance everyone first so the contact grid and all coordinates describe the same time slice.
    for(const p of this.people){const motion=.45+mobility*1.05;p.x+=p.vx*motion;p.y+=p.vy*motion;if(p.x<.01||p.x>.99)p.vx*=-1;if(p.y<.02||p.y>.98)p.vy*=-1;const jitter=.00035*motion;p.vx=Math.max(-.009,Math.min(.009,p.vx+(Math.random()-.5)*jitter));p.vy=Math.max(-.009,Math.min(.009,p.vy+(Math.random()-.5)*jitter));
      if(p.status==='E'&&this.day>=p.timer){p.status='I';p.timer=this.day+this.profile.contagious;}else if(p.status==='I'&&this.day>=p.timer){p.status='R';p.timer=this.day+3;}
      else if(p.status==='R'&&this.day>=p.timer){p.status='N';p.recoveredBefore=true;this.addNaturalImmunity(p);p.severe=false;}
    }
    for(let i=0;i<this.people.length;i++){const p=this.people[i],key=Math.floor(p.x/cell)+','+Math.floor(p.y/cell);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(i);}
    const newly=[];
    for(const p of this.people){if(p.status!=='I')continue;const cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const arr=buckets.get((cx+dx)+','+(cy+dy));if(!arr)continue;for(const j of arr){const q=this.people[j];if(q.status!=='S'&&q.status!=='N')continue;const dd=(p.x-q.x)**2+(p.y-q.y)**2;if(dd>=.0018)continue;
        const susceptibility=this.infectionSusceptibility(q);const prob=Math.min(.92,this.profile.beta*.12*Math.sqrt(mobility)*susceptibility);if(Math.random()<prob)newly.push(q);
      }}
    }
    for(const p of newly)if(p.status==='S'||p.status==='N')this.infect(p);
    const active=this.active;if(active>this.maxActive){this.maxActive=active;this.peakDay=this.day;}this.snapshot();
  }
  snapshot(){const c=this.counts,previous=this.history.length?this.history[this.history.length-1].totalCases:0;this.history.push({day:this.day,newCases:this.cases-previous,totalCases:this.cases,active:c.E+c.I,contagious:c.I,currentSevere:this.currentSevere,cumulativeSevere:this.severe});}
  isFinished(){const c=this.counts;return this.day>0&&c.E+c.I===0;}
}
globalThis.Simulation=Simulation;
