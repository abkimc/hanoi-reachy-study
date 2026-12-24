// Build a private, self-contained dashboard from the same code used by analysis.html.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const template=fs.readFileSync(path.join(root,'analysis.html'),'utf8');
const source=template.split('<script>')[1].split('let data;')[0];
const api={};
vm.runInNewContext(source,api);
module.exports=api;
if(require.main===module) {
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw Error('Use node integrations/report.cjs responses.csv ../private.html');
  const distance=path.relative(root,path.resolve(output));
  if(!distance.startsWith('..'+path.sep)&&!path.isAbsolute(distance))throw Error('Keep private results outside the published study.');
  const data=api.prepare(api.csv(fs.readFileSync(input,'utf8')));
  const payload=JSON.stringify(data).replaceAll('<','\\u003c');
  fs.writeFileSync(output,template.replace('application/json">null</script>',()=> 'application/json">'+payload+'</script>'),{flag:'wx'});
  console.log('Sessions',data.sessions.length,'Bonus rows',data.bonuses.length,'Invalid rows',data.skipped.length,'Duplicates',data.duplicated.length);
}
