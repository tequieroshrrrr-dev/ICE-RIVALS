// Approximate landmark positions on the six 336px team portraits.
function face(cx,eyes,eyeSpan,nose,mouth,chin,top,hairColor,eyeColor,jawWidth,beard='none'){
 return {method:'portrait',landmarks:{width:336,height:336,cx,eyes,eyeSpan,nose,mouth,chin,top,brow:eyes-11,forehead:top+30},
 shape:{hairColor,eyeColor,jawWidth,beard,beardColor:hairColor,beardLengthMM:3,headWidth:Math.min(1.05,42/eyeSpan),chinLengthMM:Math.round((chin-mouth-32)*.65)}};
}
export const extraFaces={
 'rus-8481721':face(166,144,40,166,185,219,71,'#65432e','#53748a',.94),
 'rus-8482177':face(164,127,39,154,171,205,52,'#241711','#70624c',.97,'stubble'),
 'rus-8482100':face(170,116,42,141,160,197,37,'#281d19','#67828a',1.06),
 'rus-8481617':face(166,145,41,170,188,216,71,'#53331f','#675943',1.04,'stubble'),
 'rus-8483525':face(170,157,40,182,200,230,71,'#362419','#618198',.99),
 'rus-8478009':face(169,143,37,169,184,212,72,'#38241b','#5b807d',.98,'stubble')
};
