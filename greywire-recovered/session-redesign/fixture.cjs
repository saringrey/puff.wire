// Isolated preview only. Never included in the installed renderer.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'dist/assets/index-BGUHQqkd.js');
const fixture = `
const previewProfiles = ['High Flavor','Balanced Flavor','Strong Vapor','BigCloudsBrah'].map((name,slot)=>({name,slot,tempF:[490,510,521,545][slot],durationS:slot===3?60:40}));
ee.setState({connection:'CONNECTED',telemetry:{deviceName:'Session Preview',firmware:'Preview',serial:null,model:null,phase:'IDLE',tempF:69,targetF:545,timeRemainingS:0,totalTimeS:60,batteryPct:84,charging:false,dabs:142,chamber:'3DXL',resistanceOhm:null,powerW:null,dutyPct:null,voltageV:null,voltageIsEstimate:true,rssi:null,activeSlot:3,profiles:previewProfiles,stealth:false},
runProfile:async(slot)=>{const state=ee.getState(),p=state.drafts[slot]??state.telemetry.profiles[slot];ee.setState({connection:'HEATING',telemetry:{...state.telemetry,phase:'PREHEAT',targetF:p.tempF,totalTimeS:p.durationS,timeRemainingS:p.durationS},session:{kind:'profile',name:p.name,slot,startedAt:Date.now(),atTempAt:null,curve:null,boosts:0,peakF:69,sumAtTemp:0,nAtTemp:0,draws:0}})},
stopSession:async()=>ee.setState({connection:'CONNECTED',session:null,telemetry:{...ee.getState().telemetry,phase:'IDLE'}}),
boost:async()=>ee.setState({session:{...ee.getState().session,boosts:1},telemetry:{...ee.getState().telemetry,timeRemainingS:75,totalTimeS:75}})});
Ie.getState().setFavorite(3);
`;
let bundle = fs.readFileSync(target, 'utf8');
const marker = 'Bw.createRoot(document.getElementById("root"))';
if (!bundle.includes(marker)) throw new Error('Renderer mount not found');
fs.writeFileSync(path.join(root,'dist/assets/session-preview.js'), bundle.replace(marker,fixture+'\n'+marker));
const html = fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
fs.writeFileSync(path.join(root,'dist/session-preview.html'),html.replace('index-BGUHQqkd.js','session-preview.js'));
