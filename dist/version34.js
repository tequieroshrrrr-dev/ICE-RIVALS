// Existing shared R32/R33 links keep their explicitly selected player set.
export function matchVersion(params){
 if(params.get('era')==='2016')return 'classic';
 const id=params.get('models');
 return ['classic','r40','r33','r34','r47'].includes(id)?id:'r47';
}
