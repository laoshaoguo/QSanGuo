const {readFileSync,writeFileSync} = require('node:fs');
const path = require('node:path');
const local = name => path.join(__dirname,name);
const read = name => readFileSync(local(name),'utf8');
const offline = read('offline.html');
const oldStart = '  // v23/game.js\n';
const start = '  // V8.0 bundled game\n';
const end = '\n})();\n\n</script>';
const offset = offline.includes(start) ? offline.indexOf(start) : offline.indexOf(oldStart);
const tail = offline.lastIndexOf(end);
if (offset<0 || tail<=offset) throw Error('找不到离线版游戏代码区域');
const progression = read('progression.js').replace(/^export /gm,'');
const game = read('game.js').replace(/^import .*;\r?\n/gm,'');
const prefix = offline.slice(0,offset).replaceAll('V2.4','V2.5')
  .replace(/^window\.__embeddedModels=(\{.*\});$/m,(_,json)=>{
    const models = JSON.parse(json);
    for (const name of Object.keys(models)) {
      if (name.startsWith('assets/enemies/')) {
        models[name] = 'data:model/gltf-binary;base64,' + readFileSync(local(name)).toString('base64');
      }
    }
    return 'window.__embeddedModels='+JSON.stringify(models)+';';
  });
writeFileSync(local('offline.html'),
  prefix + start + '  (()=>{\n' + progression + '\n' + game + '\n  })();' + offline.slice(tail));
