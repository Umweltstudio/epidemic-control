// Grössenordnungen zur Veranschaulichung; keine klinischen Prognoseparameter.
globalThis.VirusProfiles = {
  measles: {
    name:'Masern', beta:.34, incubation:11, contagious:8,
    naturalImmunity:Infinity, naturalInf:1, naturalSevere:.99,
    vaccineInf:.97, vaccineSevere:.98, vaccineDelay:14, vaccineDuration:Infinity, vaccineWaning:false,
    mutation:0, severity:.04, note:'Masern sind sehr ansteckend; Immunität hält im Modell dauerhaft.'
  },
  influenza: {
    name:'Influenza', beta:.20, incubation:2, contagious:6,
    naturalImmunity:240, naturalInf:.60, naturalSevere:.70,
    vaccineInf:.50, vaccineSevere:.65, vaccineDelay:10, vaccineDuration:180, vaccineWaning:true,
    naturalInfWaning:true, severity:.025, strains:4, note:'Didaktische Annahme: vier manuell einführbare Stämme mit Kreuzschutz 100 %, 60 %, 25 % und 10 % nach Abstand; Schutz lässt nach.'
  },
  covid: {
    name:'SARS-CoV-2', beta:.24, incubation:4, contagious:7,
    naturalImmunity:270, naturalInf:.75, naturalSevere:.88, naturalInfDuration:270, naturalSevereDuration:540, naturalWaning:true,
    vaccineInf:.65, vaccineSevere:.90, vaccineDelay:10, vaccineDuration:240, vaccineInfDuration:180, vaccineSevereDuration:540, vaccineWaning:true,
    severity:.035, note:'Didaktische Annahme: manuell einführbare Variantenflucht betrifft vorwiegend den Infektionsschutz; Schutz vor schwerem Verlauf lässt langsamer nach.'
  },
  pertussis: {
    // Didaktische Annahmen: Immunität 10 Jahre, Impfschutz 8 Jahre (in Simulationstagen).
    // 21 Tage Ansteckungszeit; ein länger anhaltender Husten wird nicht als infektiöse Phase modelliert.
    name:'Keuchhusten (Bordetella pertussis)', beta:.28, incubation:7, contagious:21,
    naturalImmunity:3650, naturalInf:.95, naturalSevere:.75,
    vaccineInf:.75, vaccineSevere:.80, vaccineDelay:10, vaccineDuration:2920, vaccineWaning:true,
    mutation:0, severity:.04, note:'Didaktische Annahme: 95 % Schutz nach Infektion für 10 Jahre; Impfschutz lässt über 8 Jahre nach. Impfdurchbrüche bleiben möglich.'
  }
};
