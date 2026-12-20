// Partition by the original sentence. A multi-sentence rewrite is one edit.
// Keep the user's decision and the actual text difference separate.
export function revisionGroups(rows, done) {
  const changed=[],kept=[],attention=[],quiet=[];
  rows.forEach((row,i)=>{
    if(Object.hasOwn(done,i)){
      (done[i].text===row.text?kept:changed).push(i);
    }else if(row.issues.length||row.automatic||!row.evidence.length){
      attention.push(i);
    }else quiet.push(i);
  });
  return {changed,kept,attention,quiet,pending:[...attention,...quiet]};
}
