#!/bin/bash
# One-shot dev server verification: start, wait, probe routes, report.
cd /home/z/my-project

# clean port
pkill -f "next dev" 2>/dev/null; sleep 1

nohup bash -c 'node node_modules/.bin/next dev -p 3000 2>&1 | tee dev.log' >/dev/null 2>&1 &

# wait for readiness
for i in $(seq 1 40); do
  if node -e "require('http').get({host:'127.0.0.1',port:3000,path:'/'},r=>{process.exit(0)}).on('error',()=>process.exit(1))" 2>/dev/null; then
    break
  fi
  sleep 1
done

probe() {
  node -e "
    const http = require('http');
    const req = http.request({host:'127.0.0.1',port:3000,path:'$1',method:'GET',timeout:90000}, res => {
      let n=0; res.on('data',c=>n+=c.length);
      res.on('end',()=>{ console.log('$1 -> '+res.statusCode+' ('+n+' bytes)'); process.exit(0); });
    });
    req.on('error', e => { console.log('$1 -> ERR '+e.code); process.exit(1); });
    req.end();
  " 2>&1
}

echo "=== route probes ==="
probe /
probe /peaks
probe /programs
probe /reports
probe /articles
probe /api/health

echo "=== dev.log tail ==="
tail -30 dev.log
