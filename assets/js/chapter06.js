/* Standalone, hypothetical regional transport examples. */
"use strict";

(function () {
  const sum = values => values.reduce((total, value) => total + value, 0);
  const totals = matrix => [matrix.map(sum), matrix[0].map((_,j)=>sum(matrix.map(row=>row[j])))];
  const baselineRoads = [{time:10,capacity:1000,alpha:.15,beta:4},{time:15,capacity:2000,alpha:.15,beta:4}];

  function ipf(seed, rows, cols, limit = 100, tolerance = 1e-8) {
    // A 2-by-2 table is determined by its first cell once its margins are known.
    const total = sum(rows);
    let table = seed.map(row=>[...row]);
    if (total !== sum(cols)) return {status:"unequal totals",table,history:[]};
    let lower = Math.max(0, rows[0]-cols[1]), upper = Math.min(rows[0],cols[0]);
    const zeros = [[0,rows[0]],[cols[0],cols[0]-rows[1]]];
    seed.forEach((row,i)=>row.forEach((value,j)=>{
      if(value===0) {
        lower=Math.max(lower,zeros[i][j]);
        upper=Math.min(upper,zeros[i][j]);
      }
    }));
    if(lower>upper) return {status:"infeasible zero pattern",table,history:[]};
    const error = () => Math.max(...totals(table).flatMap((group,i)=>group.map((value,j)=>Math.abs(value-[rows,cols][i][j]))));
    const history = [];
    for(let i=1;i<=limit&&error()>tolerance;i+=1) {
      const rowFit=table.map((row,i)=>row.map(value=>sum(row)===0?0:value*rows[i]/sum(row)));
      const existing=totals(rowFit)[1];
      table=rowFit.map(row=>row.map((value,j)=>existing[j]===0?0:value*cols[j]/existing[j]));
      history.push({i,rowFit,table,error:error()});
    }
    return {status:error()<=tolerance?"converged":"iteration limit reached",table,history,error:error()};
  }

  function shortestPath(edges,origin,destination) {
    const distances=new Map([[origin,0]]), predecessor=new Map(), settled=new Set();
    for (;;) {
      let next, best=Infinity;
      for(const [node,distance] of distances) {
        if(!settled.has(node)&&distance<best) {next=node;best=distance;}
      }
      if(next===undefined) return null;
      if(next===destination) {
        const path=[];
        while(predecessor.has(next)) {
          const edge=predecessor.get(next);
          path.unshift(edge);
          next=edge.from;
        }
        return {time:best,path};
      }
      settled.add(next);
      for(const edge of edges.filter(edge=>edge.from===next)) {
        const candidate=best+edge.time;
        if(candidate<(distances.get(edge.to)??Infinity)) {
          distances.set(edge.to,candidate);
          predecessor.set(edge.to,edge);
        }
      }
    }
  }

  function aggregateTrips(trips, period) {
    const people=new Map(), vehicles=new Map();
    for(const trip of trips.filter(trip=>trip.period===period)) {
      const key=[trip.origin,trip.destination,trip.mode].join("|");
      people.set(key,(people.get(key)??0)+1);
      if(trip.mode==="Auto"&&!vehicles.has(trip.movement)) vehicles.set(trip.movement,trip);
    }
    return {people,vehicles:[...vehicles.values()]};
  }

  function bpr(flow,{time,capacity,alpha,beta}) {
    return time*(1+alpha*(flow/capacity)**beta);
  }

  function toll(flow,{time,capacity,alpha,beta}) {
    return time*alpha*beta*(flow/capacity)**beta;
  }

  function integral(flow,{time,capacity,alpha,beta}) {
    return time*flow*(1+alpha*(flow/capacity)**beta/(beta+1));
  }

  function boundedRoot(fn,lo,hi) {
    if(fn(lo)>=0) return lo;
    if(fn(hi)<=0) return hi;
    for(let i=0;i<55;i+=1) {
      const mid=(lo+hi)/2;
      if(fn(mid)>0) hi=mid;
      else lo=mid;
    }
    return (lo+hi)/2;
  }

  function equilibrium(demand,roads,social=false) {
    const cost=(flow,road)=>bpr(flow,road)+(social?toll(flow,road):0);
    return boundedRoot(x=>cost(x,roads[0])-cost(demand-x,roads[1]),0,demand);
  }

  function roadStats(x,demand,roads) {
    const flows=[x,demand-x];
    const times=flows.map((flow,i)=>bpr(flow,roads[i]));
    const tolls=flows.map((flow,i)=>toll(flow,roads[i]));
    const total=sum(flows.map((flow,i)=>flow*times[i]));
    const minimum=demand*Math.min(...times);
    return {flows,times,tolls,total,average:demand>0?total/demand:0,
      gap:total>0?Math.max(0,(total-minimum)/total):0,
      objective:sum(flows.map((flow,i)=>integral(flow,roads[i])))};
  }

  function lineSearch(x,y,demand,roads) {
    const direction=y-x;
    if(direction===0) return 0;
    return boundedRoot(step=>{
      const next=x+step*direction;
      return direction*(bpr(next,roads[0])-bpr(demand-next,roads[1]));
    },0,1);
  }

  function assignment(method,demand,roads,updates) {
    let x=roads[0].time<=roads[1].time?demand:0;
    const history=[];
    for(let k=1;k<=updates+1;k+=1) {
      const stats=roadStats(x,demand,roads);
      const y=stats.times[0]<=stats.times[1]?demand:0;
      const step={AON:1,MSA:1/(k+1),FW:method==="FW"?lineSearch(x,y,demand,roads):0}[method];
      history.push({k,x,y,step,...stats});
      x=Math.max(0,Math.min(demand,x+step*(y-x)));
    }
    return history;
  }

  function lineStrategy(lines, waitWeight) {
    const ordered=lines.filter(line=>line.frequency>0).sort((a,b)=>a.cost-b.cost);
    const chosen=[];
    let numerator=waitWeight, denominator=0;
    for(const line of ordered) {
      if(denominator>0&&line.cost>=numerator/denominator) break;
      chosen.push(line);
      denominator+=line.frequency;
      numerator+=line.frequency*line.cost;
    }
    if(!denominator) return {cost:Infinity,wait:Infinity,boardings:[]};
    return {cost:numerator/denominator,wait:1/denominator,
      boardings:chosen.map(line=>({...line,probability:line.frequency/denominator}))};
  }

  function hyperpath(demand, a, b, expressFrequency) {
    const next = [
      lineStrategy([{name:"X local",frequency:.1,cost:10},{name:"X express",frequency:expressFrequency,cost:13}],1),
      lineStrategy([{name:"Y connector",frequency:.15,cost:9}],1)
    ];
    const origin=lineStrategy([{name:"A to X",frequency:a,cost:8+next[0].cost,node:0},
      {name:"B to Y",frequency:b,cost:9+next[1].cost,node:1}],1);
    const transfers=origin.boardings.flatMap(first=>next[first.node].boardings.map(second=>
      ({route:first.name+" → "+second.name,count:demand*first.probability*second.probability})));
    return {origin,next,transfers};
  }

  function headwayStats(headways) {
    const mean=sum(headways)/headways.length;
    const variance=sum(headways.map(h=>(h-mean)**2))/headways.length;
    const wait=(mean+variance/mean)/2;
    return {mean,variance,cv:Math.sqrt(variance)/mean,wait,excess:wait-mean/2};
  }

  function arrivals(a,b,passenger,cycle=20) {
    const events=[...new Set([...a,...b])].sort((x,y)=>x-y);
    const gaps=events.map((value,i)=>(events[i+1]??events[0]+cycle)-value);
    const next=events.find(value=>value>=passenger)??events[0]+cycle;
    return {events,stats:headwayStats(gaps),next,wait:next-passenger};
  }

  function carProbability(car,transit,sensitivity) {
    return 1/(1+Math.exp(sensitivity*(car-transit)));
  }

  function feedback({demand,capacity,running,headway,sensitivity,damping,iterations,initial=.5}) {
    const road={time:20,capacity,alpha:.15,beta:4};
    const transit=running+headway/2;
    const desired=q=>demand*carProbability(bpr(q,road),transit,sensitivity);
    const target=boundedRoot(q=>q-desired(q),0,demand);
    let q=demand*initial;
    const history=[];
    for(let k=0;k<=iterations;k+=1) {
      const next=desired(q);
      history.push({k,q,next,auto:bpr(q,road),residual:Math.abs(next-q)});
      q+=(next-q)*damping;
    }
    return {transit,target,targetAuto:bpr(target,road),history};
  }

  function uniform(seed,key,stream=0) {
    let y=(seed+Math.imul(key+1,0x9E3779B1)+Math.imul(stream,0x85EBCA77))|0;
    y=Math.imul(y^(y>>>16),0x21f0aaad);
    y=Math.imul(y^(y>>>15),0x735a2d97);
    return (((y^(y>>>15))>>>0)+.5)/4294967296;
  }

  function compareDraws(seed,n,repetitions,p1,p2) {
    const paired=[], independent=[];
    for(let r=0;r<repetitions;r+=1) {
      const counts=[0,0,0];
      for(let i=0;i<n;i+=1) {
        const key=r*n+i;
        const u=uniform(seed,key);
        counts[0]+=Number(u<p1);
        counts[1]+=Number(u<p2);
        counts[2]+=Number(uniform(seed,key,1)<p2);
      }
      paired.push((counts[1]-counts[0])/n);
      independent.push((counts[2]-counts[0])/n);
    }
    return {paired,independent};
  }

  function allocateWorkers(matrix, origins, jobs, seed, reverse) {
    const remaining=[...jobs], independent=[[0,0],[0,0]], constrained=[[0,0],[0,0]];
    for(const i of reverse?[1,0]:[0,1]) {
      const p=origins[i]>0?matrix[i][0]/origins[i]:0;
      for(let worker=0;worker<origins[i];worker+=1) {
        const u=uniform(seed,i*100000+worker);
        independent[i][u<p?0:1]+=1;
        const selected=remaining[0]===0?1:remaining[1]===0||u<p?0:1;
        constrained[i][selected]+=1;
        remaining[selected]-=1;
      }
    }
    return {independent,constrained};
  }

  if(typeof module==="object"&&module.exports) module.exports={ipf,shortestPath,aggregateTrips,bpr,toll,integral,
    equilibrium,roadStats,lineSearch,assignment,lineStrategy,hyperpath,headwayStats,arrivals,feedback,uniform,
    compareDraws,allocateWorkers,baselineRoads};
  if(typeof document==="undefined") return;

  const numeric=(label,value,min,max,step=1,type="number")=>({label,value,min,max,step,type});
  const range=(label,value,min,max,step=1)=>numeric(label,value,min,max,step,"range");
  const select=(label,value,options)=>({label,value,options});
  const seed=value=>numeric("Random seed",value,0,4294967295);
  const fmt=(value,digits=2)=>Number.isFinite(value)?value.toLocaleString("en-CA",{maximumFractionDigits:digits}):"—";
  const pct=value=>fmt(100*value,2)+"%";
  const labels=["A","B","C"];

  function table(caption,headers,rows) {
    return `<div class="table-wrap"><table class="content-table compact"><caption>${caption}</caption><thead>
      <tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>
      ${rows.map(([key,...values])=>`<tr><th scope="row">${key}</th>${values.map(value=>`<td>${value}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>`;
  }

  function matrixTable(caption,matrix) {
    const [rows,cols]=totals(matrix);
    const headings=matrix[0].map((_,i)=>labels[i]);
    return table(caption,["Origin",...headings,"Total"],[...matrix.map((row,i)=>[labels[i],...row.map(x=>fmt(x)),fmt(rows[i])]),
      ["Total",...cols.map(x=>fmt(x)),fmt(sum(rows))]]);
  }

  function lineChart(title,xLabel,yLabel,series,xRange,yRange,marker=null) {
    const x=v=>72+(v-xRange[0])/(xRange[1]-xRange[0])*475;
    const y=v=>181-(v-yRange[0])/(yRange[1]-yRange[0])*142;
    const palette=["chart-line-damped","chart-line-plain","tour-walk-line"];
    const described=series.map(group=>group.name).join(", ");
    const ticks=(low,high)=>[low,(low+high)/2,high];
    const tickLabel=v=>Math.abs(v)>=10000?v.toExponential(1):fmt(v,1);
    return `<div class="chart choice-chart"><svg viewBox="0 0 600 235" role="img">
      <title>${title}</title><desc>${yLabel} by ${xLabel}. Series are ${described}. Exact values appear with the chart.</desc>
      ${ticks(...yRange).map(v=>`<path class="gridline" d="M72 ${y(v)}H547"/><text x="65" y="${y(v)+5}" text-anchor="end">${tickLabel(v)}</text>`).join("")}
      <path class="method-axis" d="M72 39V181H547"/>
      <text x="72" y="23">${yLabel}</text><text x="310" y="230" text-anchor="middle">${xLabel}</text>
      ${ticks(...xRange).map(v=>`<text x="${x(v)}" y="204" text-anchor="middle">${fmt(v,2)}</text>`).join("")}
      ${series.map((s,i)=>`<polyline class="${palette[i]}" fill="none" stroke-width="2.4" points="${s.points.map(([a,b])=>`${x(a)},${y(b)}`).join(" ")}"/>`).join("")}
      ${marker?`<circle class="method-optimum" r="5" cx="${x(marker[0])}" cy="${y(marker[1])}"/>`:""}
      </svg></div>` + (series.length>1?`<div class="chart-legend">${series.map((s,i)=>
        `<span><i class="${["","plain","tour-walk-key"][i]}"></i>${s.name}</span>`).join("")}</div>`:"");
  }

  function allocationBars(title,labels,values,maximum) {
    return `<ul class="choice-bars" aria-label="${title}">${values.map((value,i)=>
      `<li><span>${labels[i]}</span><span class="choice-bar" aria-hidden="true"><span style="width:${100*value/maximum}%"></span></span><strong>${fmt(value,1)}</strong></li>`).join("")}</ul>`;
  }

  const trips=[
    {period:"AM",person:"1",origin:"A",destination:"C",mode:"Auto",movement:"V1"},
    {period:"AM",person:"2",origin:"A",destination:"C",mode:"Auto",movement:"V1"},
    {period:"AM",person:"3",origin:"A",destination:"B",mode:"Auto",movement:"V2"},
    {period:"AM",person:"4",origin:"C",destination:"A",mode:"Transit"},
    {period:"PM",person:"1",origin:"C",destination:"A",mode:"Auto",movement:"V3"},
    {period:"PM",person:"4",origin:"A",destination:"C",mode:"Transit"},
    {period:"PM",person:"5",origin:"B",destination:"B",mode:"Walk"}
  ];

  const edge=(from,to,time)=>({from,to,time});
  const demandControl=range("Demand (veh/h)",2000,0,4000,50);
  const iterationControl=range("Number of updates",12,1,60);
  const roadNames=["Route 1","Route 2"];
  const capacityControls=[range("Route 1 capacity (veh/h)",1000,300,3500,50),range("Route 2 capacity (veh/h)",2000,300,3500,50)];
  const roadsWith=(a,b)=>baselineRoads.map((road,i)=>({...road,capacity:[a,b][i]}));
  const assignmentRows=history=>history.map(d=>[d.k,fmt(d.x),fmt(d.flows[1]),fmt(d.times[0]),fmt(d.times[1]),
    fmt(d.y),fmt(d.step,4),pct(d.gap)]);
  const assignmentHeaders=["k","R1 flow","R2 flow","R1 min","R2 min","R1 AON","Step to next","Gap"];
  const gapPlot=(series,maxK)=>lineChart("Convergence of road assignment","Iteration","Relative gap (%)",
    series.map(s=>({name:s.name,points:s.history.map(d=>[d.k,100*d.gap])})),[1,maxK],
    [0,Math.max(1,...series.flatMap(s=>s.history.map(d=>100*d.gap)))]);

  const workSeed=[[800,200],[400,600]];
  const descriptions=[
    {name:"GTAModel V4",evidence:"Documented architecture · TMG",stages:[
      ["Inputs","Households, persons, employment and network scenarios"],
      ["Usual locations and resources","Workplace and school; V4.1 license and ownership models"],
      ["TASHA","Generate episodes, schedule activities and form trips"],
      ["Mode choice","Assign modes with household resource interactions"],
      ["Network loading","Aggregate by period, add other demand, assign in Emme and return level of service"]]},
    {name:"GGHM V4",evidence:"Documented architecture · Metrolinx Figure C-1",stages:[
      ["Inputs","Standalone population and firm synthesis; land use and accessibility"],
      ["Long-term choices","Work-at-home, work, school and auto ownership"],
      ["Tours","Coordinated daily pattern, tour frequency and at-work subtours"],
      ["Trips","Stops, trip conversion, time periods and non-work/school destinations"],
      ["Supply and feedback","Mode and optional station choice, road and congested transit assignment, nested feedback"]]},
    {name:"Generic ActivitySim deployment",evidence:"Conceptual deployment · consult the regional configuration",stages:[
      ["Inputs","Synthetic household and person tables plus network skims"],
      ["Usual locations and resources","Configured long-term models where used"],
      ["Tours","Daily activity pattern, tour frequency, destinations and time windows as configured"],
      ["Trips","Intermediate stops and trip-level choice models with tour context"],
      ["Supply and feedback","An external or integrated assignment workflow can return updated skims"]]}
  ];

  const demos={
    population:{
      inputs:[select("Synthesis method",0,["Preserve income–vehicle association","Sample characteristics independently"])],
      render([independent]) {
        const values=independent?[[15,35],[15,35]]:[[25,25],[5,45]];
        return [`Both income groups have 50 households and 30 households have no vehicle. No-vehicle rate by income is ${pct(values[0][0]/50)} lower income and ${pct(values[1][0]/50)} higher income.`,
          table("Hypothetical joint distribution",["Income","No vehicle","Vehicle","Income total"],[
            ["Lower",...values[0],50],["Higher",...values[1],50],["Total",30,70,100]])+
          allocationBars("Joint cells out of 50 possible",["Lower · no car","Lower · car","Higher · no car","Higher · car"],values.flat(),50)+
          allocationBars("Marginal totals out of 100",["Lower income","Higher income","No vehicle","Vehicle"],[50,50,30,70],100)];
      }
    },
    ipf:{
      inputs:[...["AA","AB","BA","BB"].map((s,i)=>numeric("Seed "+s,[10,10,10,30][i],0,2000)),
        ...["Row A","Row B","Column A","Column B"].map((s,i)=>numeric(s+" target",[40,60,30,70][i],0,2000)),
        numeric("Maximum full iterations",30,0,150)],
      render([aa,ab,ba,bb,oa,ob,da,db,limit]) {
        const result=ipf([[aa,ab],[ba,bb]],[oa,ob],[da,db],limit);
        const first=result.history[0];
        const invalid=result.error===undefined;
        return [invalid?`Fitting stopped because of ${result.status}.`:
          `IPF ${result.status} after ${result.history.length} complete cycles. Largest margin error ${fmt(result.error,8)}.`,
          (first?matrixTable("First row adjustment",first.rowFit)+matrixTable("First column adjustment",first.table):"")+
          matrixTable(invalid?"Original seed":"Current fit after the requested iterations",result.table)+
          (first?table("Margin errors after complete cycles",["Cycle","Largest error"],result.history
            .filter((r,i)=>i<5||i===result.history.length-1).map(r=>[r.i,fmt(r.error,8)])):"")];
      }
    },
    od:{
      inputs:[select("Departure period",0,["AM","PM"]),range("A to B road time (min)",4,1,18)],
      render([period,ab]) {
        const name=["AM","PM"][period];
        const {people,vehicles}=aggregateTrips(trips,name);
        const network=[edge("A","B",ab),edge("B","C",4),edge("A","C",10),edge("C","B",5),edge("B","A",6),edge("C","A",9)];
        const linkFlows=new Map(network.map(e=>[e,0]));
        for(const vehicle of vehicles) {
          const shortest=shortestPath(network,vehicle.origin,vehicle.destination);
          shortest.path.forEach(link=>linkFlows.set(link,linkFlows.get(link)+1));
        }
        const demandMatrix=mode=>labels.map(o=>labels.map(d=>people.get([o,d,mode].join("|"))??0));
        const autoMatrix=labels.map(o=>labels.map(d=>vehicles.filter(v=>v.origin===o&&v.destination===d).length));
        return [`${name} has ${sum([...people.values()])} person trips and ${vehicles.length} distinct auto vehicle movements.`,
          table("Person trip records",["Person","Origin","Destination","Mode","Vehicle movement"],trips
            .filter(t=>t.period===name).map(t=>[t.person,t.origin,t.destination,t.mode,t.movement??"—"]))+
          ["Auto","Transit","Walk"].map(mode=>matrixTable(mode+" person trips",demandMatrix(mode))).join("")+
          matrixTable("Auto vehicle movements",autoMatrix)+
          table("Directed road assignment using current fixed times",["Link","Minutes","Vehicles"],network.map(e=>
            [e.from+" → "+e.to,e.time,linkFlows.get(e)]))+
          table("Road shortest-path skim in minutes",["Origin",...labels],labels.map(o=>[o,...labels.map(d=>
            o===d?"—":fmt(shortestPath(network,o,d)?.time))]))];
      }
    },
    bpr:{
      inputs:[range("Free-flow time (min)",10,2,30),range("Capacity (veh/h)",1000,300,3000,50),
        range("Traffic flow (veh/h)",2000,0,5000,50),range("Alpha",.15,0,1,.05),range("Beta",4,1,6)],
      render([time,capacity,flow,alpha,beta]) {
        const road={time,capacity,alpha,beta}, ratio=flow/capacity, length=Math.max(2.2,ratio);
        const points=Array.from({length:45},(_,i)=>[length*i/44,bpr(length*i*capacity/44,road)]);
        return [`Volume-to-capacity ratio ${fmt(ratio,3)}. Travel time ${fmt(bpr(flow,road))} min including ${fmt(bpr(flow,road)-time)} min of modeled delay.`,
          lineChart("Volume–delay curve","Volume / capacity","Minutes",[{name:"BPR",points}],[0,length],[0,bpr(length*capacity,road)],[ratio,bpr(flow,road)])];
      }
    },
    aon:{
      inputs:[range("Assignment updates",0,0,10)],animate:true,
      render([steps]) {
        const history=assignment("AON",2000,baselineRoads,steps), last=history.at(-1);
        return [`After ${steps} updates, flows are ${fmt(last.x)} and ${fmt(last.flows[1])} veh/h. Current costs are ${fmt(last.times[0])} and ${fmt(last.times[1])} min.`,
          allocationBars("Current vehicles per hour",roadNames,last.flows,2000)+
          table("Repeated full rerouting from the free-flow assignment",assignmentHeaders,assignmentRows(history))];
      }
    },
    ue:{
      inputs:[range("Manual flow on Route 1 (veh/h)",1000,0,2000,1)],
      render([flow]) {
        const x=equilibrium(2000,baselineRoads);
        const manual=roadStats(flow,2000,baselineRoads), exact=roadStats(x,2000,baselineRoads);
        return [`UE uses ${fmt(x)} and ${fmt(2000-x)} veh/h. Both paths cost ${fmt(exact.times[0],4)} min. The manual split has gap ${pct(manual.gap)}.`,
          table("Manual and solved assignments",["Route","Manual flow","Manual time","UE flow","UE time"],roadNames.map((r,i)=>
            [r,fmt(manual.flows[i]),fmt(manual.times[i],4),fmt(exact.flows[i]),fmt(exact.times[i],4)]))+
          `<p class="caption">At the solved split, used-route time difference is ${fmt(Math.abs(exact.times[0]-exact.times[1]),9)} min.</p>`];
      }
    },
    system:{
      inputs:[demandControl,...capacityControls,range("Value of time ($/h)",18,0,60)],
      render([demand,a,b,vot]) {
        const roads=roadsWith(a,b);
        const ue=roadStats(equilibrium(demand,roads),demand,roads), so=roadStats(equilibrium(demand,roads,true),demand,roads);
        const ratio=so.total>0?fmt(ue.total/so.total,5):"undefined at zero demand";
        return [`UE uses ${fmt(ue.total/60)} vehicle-hours in the one-hour period. SO uses ${fmt(so.total/60)}. Price of Anarchy ${ratio}.`,
          table("Private and marginal social times",["Route","UE flow","UE min","SO flow","SO min","SO marginal min","SO toll min","SO toll $"],
            roadNames.map((r,i)=>[r,fmt(ue.flows[i]),fmt(ue.times[i]),fmt(so.flows[i]),fmt(so.times[i]),
              fmt(so.times[i]+so.tolls[i]),fmt(so.tolls[i]),fmt(so.tolls[i]*vot/60)]))+
          table("System averages",["Measure","UE","SO"],[["Average minutes per vehicle",fmt(ue.average),fmt(so.average)]])];
      }
    },
    msa:{
      inputs:[iterationControl],
      render([updates]) {
        const history=assignment("MSA",2000,baselineRoads,updates);
        const end=history.at(-1);
        return [`After ${updates} updates, Route 1 has ${fmt(end.x)} veh/h and relative gap is ${pct(end.gap)}.`,
          gapPlot([{name:"MSA",history}],updates+1)+
          table("Initial assignment is k = 1",assignmentHeaders,assignmentRows(history.filter((d,i)=>i<7||i===history.length-1)))];
      }
    },
    fw:{
      inputs:[range("Starting flow on Route 1 (veh/h)",2000,0,2000,1),range("Candidate step size",.5,0,1,.01),range("MSA iteration k",1,1,30)],
      render([x,step,k]) {
        const costs=roadStats(x,2000,baselineRoads), y=costs.times[0]<=costs.times[1]?2000:0;
        const evaluate=lambda=>roadStats(x+lambda*(y-x),2000,baselineRoads).objective;
        const best=lineSearch(x,y,2000,baselineRoads), msa=1/(k+1);
        const points=Array.from({length:41},(_,i)=>[i/40,evaluate(i/40)]);
        const low=evaluate(best), high=Math.max(...points.map(p=>p[1])), pad=Math.max(1,(high-low)*.05);
        return [`AON proposes ${fmt(y)} veh/h on Route 1. Optimal step ${fmt(best,6)} reduces the objective by ${fmt(evaluate(0)-low)}.`,
          lineChart("Beckmann objective along an AON direction","Step size","Beckmann objective",[{name:"Objective",points}],[0,1],[low-pad,high+pad],[best,low])+
          table("Steps from the same current flow",["Step","Value","Objective","Route 1 flow","Gap"],[["Selected",step],["MSA",msa],["Optimal",best]]
            .map(([key,lambda])=>[key,fmt(lambda,6),fmt(evaluate(lambda)),fmt(x+lambda*(y-x)),pct(roadStats(x+lambda*(y-x),2000,baselineRoads).gap)]))];
      }
    },
    comparison:{
      inputs:[iterationControl,demandControl],
      render([updates,demand]) {
        const series=[["AON","AON"],["MSA","MSA"],["Frank–Wolfe","FW"]].map(([name,key])=>
          ({name,history:assignment(key,demand,baselineRoads,updates)}));
        return [`Each method started on the same free-flow shortest route and ran ${updates} updates.`,
          gapPlot(series,updates+1)+table("Final state on the same network",["Method","R1 flow","R2 flow","Beckmann objective","Gap"],series.map(({name,history})=>{
            const d=history.at(-1);
            return [name,...d.flows.map(x=>fmt(x)),fmt(d.objective),pct(d.gap)];
          }))];
      }
    }
  };

  Object.assign(demos,{
    common:{
      inputs:[range("Bus 1 frequency (veh/h)",3,0,30),range("Bus 2 frequency (veh/h)",12,0,30),
        range("Bus 1 ride (min)",20,5,60),range("Bus 2 ride (min)",25,5,60),range("Waiting-time weight",1,0,4,.25)],
      render([a,b,ta,tb,w]) {
        const lines=[{name:"Bus 1",frequency:a/60,cost:ta},{name:"Bus 2",frequency:b/60,cost:tb}];
        const chosen=lineStrategy(lines,w);
        const rows=[[lines[0]],[lines[1]],lines].filter(group=>group.every(line=>line.frequency>0)).map(group=>{
          const f=sum(group.map(line=>line.frequency));
          return [group.map(line=>line.name).join(" or "),fmt(1/f),fmt((w+sum(group.map(line=>line.frequency*line.cost)))/f),
            group.map(line=>line.name+" "+pct(line.frequency/f)).join(", ")];
        });
        return [chosen.boardings.length?`Optimal set uses ${chosen.boardings.map(line=>line.name).join(" and ")}. Expected generalized cost ${fmt(chosen.cost)} min.`:
          "No line is running.",
          rows.length?table("First acceptable arrival under independent Poisson processes",["Set","Expected wait (min)","Generalized min","Boarding shares"],rows):""];
      }
    },
    hyperpath:{
      inputs:[range("Passengers arriving at O",100,0,300,5),range("Line A to X (veh/h)",6,0,24),
        range("Line B to Y (veh/h)",9,0,24),range("X express departures (veh/h)",12,0,24)],
      render([count,a,b,e]) {
        const result=hyperpath(count,a/60,b/60,e/60);
        const {origin,next,transfers}=result;
        return [origin.boardings.length?`Expected travel time from O is ${fmt(origin.cost,3)} min. ${fmt(sum(transfers.map(t=>t.count)))} passengers reach the destination.`:
          `No service out of O. All ${count} passengers are unassigned.`,
          `<div class="chart choice-chart"><svg viewBox="0 0 600 186" role="img"><title>Two corridors through transfer stops X and Y</title>
          <desc>Line A goes from O to X with two onward services. Line B goes from O to Y with one onward service. Flow counts are shown below.</desc>
          <path class="method-axis" d="M63 94L279 42M63 94L279 139M291 38L535 90M291 47L535 95M291 139L535 96"/>
          <circle class="choice-point" cx="60" cy="94" r="5"/><circle class="choice-point" cx="285" cy="42" r="5"/>
          <circle class="choice-point" cx="285" cy="139" r="5"/><circle class="choice-point" cx="540" cy="94" r="5"/>
          <text x="40" y="99">O</text><text x="278" y="24">X</text><text x="278" y="160">Y</text><text x="551" y="99">D</text>
          <text x="134" y="62">A · ${a}/h</text><text x="134" y="134">B · ${b}/h</text>
          <text x="334" y="34">Local 6/h, express ${e}/h</text><text x="352" y="144">Connector 9/h</text></svg></div>`+
          table("Attractive sets at the three boarding stops",["Stop","Board on first arrival of","Expected time to destination"],[
            ["O",origin.boardings.map(line=>line.name).join(", ")||"None",fmt(origin.cost,3)],
            ...next.map((s,i)=>[["X","Y"][i],s.boardings.map(line=>line.name).join(", "),fmt(s.cost,3)])])+
          (origin.boardings.length?table("Expected flow by branch and transfer",["Boarding sequence","Share of passengers from O","Passengers"],
            transfers.map(t=>[t.route,count>0?pct(t.count/count):"—",fmt(t.count,3)])):"")];
      }
    },
    schedule:{
      inputs:[select("Arrival pattern",0,["Synchronized","Evenly staggered","Irregular","Bunched"]),
        range("Passenger arrives at minute",7,0,19.5,.5)],
      render([index,passenger]) {
        const patterns=[[[0,10],[0,10]],[[0,10],[5,15]],[[0,6],[3,15]],[[0,2],[1,3]]];
        const [a,b]=patterns[index], result=arrivals(a,b,passenger);
        const sx=v=>65+23*v;
        const lane=(name,y,events)=>`<text x="52" y="${y+4}" text-anchor="end">${name}</text><path class="gridline" d="M65 ${y}H525"/>
          ${events.map(t=>`<circle class="choice-point" r="5" cx="${sx(t)}" cy="${y}"/>`).join("")}`;
        return [`This passenger waits ${fmt(result.wait)} min. A random arrival in the periodic schedule waits ${fmt(result.stats.wait)} min on average.`,
          `<div class="chart choice-chart"><svg viewBox="0 0 600 150" role="img"><title>Timetable and one passenger arrival</title>
          <desc>Dots represent vehicle departures. A dashed line marks the passenger arrival.</desc>${lane("Bus 1",44,[...a, ...a.filter(t=>t===0).map(()=>20)])}
          ${lane("Bus 2",97,[...b,...b.filter(t=>t===0).map(()=>20)])}
          <path class="chart-line-plain" stroke-width="2.5" d="M${sx(passenger)} 20v90"/>
          ${[0,5,10,15,20].map(t=>`<text x="${sx(t)}" y="133" text-anchor="middle">${t}</text>`).join("")}
          </svg></div>`+
          table("Repeated 20-minute timetable",["Series","Departure events, minute of cycle"],[
            ["Bus 1",a.join(", ")],["Bus 2",b.join(", ")],["Both, merged",result.events.join(", ")],
            ["Next departure after passenger",fmt(result.next)+" min including next cycle if needed"]])];
      }
    },
    headway:{
      inputs:[...Array.from({length:6},(_,i)=>numeric("Headway "+(i+1)+" (min)",[2,18,0,0,0,0][i],0,60,.5))],
      render(values) {
        const active=values.filter(h=>h>0);
        if(!active.length) return ["Enter at least one positive headway.",""];
        const stats=headwayStats(active);
        return [`Mean headway ${fmt(stats.mean)} min and mean wait ${fmt(stats.wait)} min. Excess wait is ${fmt(stats.excess)} min.`,
          allocationBars("Headway sequence in minutes",active.map((_,i)=>"Interval "+(i+1)),active,Math.max(...active))+
          table("Length-biased waiting under random arrivals",["Measure","Value"],[
            ["Variance (min²)",fmt(stats.variance)],["Coefficient of variation",fmt(stats.cv,3)],["Regular-service wait (min)",fmt(stats.mean/2)],
            ["Random-arrival wait (min)",fmt(stats.wait)],["Excess wait (min)",fmt(stats.excess)]])];
      }
    },
    reliability:{
      inputs:[range("A mean (min)",40,10,80),range("B mean (min)",40,10,80),
        range("A standard deviation (min)",2,0,30),range("B standard deviation (min)",15,0,30),
        range("Standard deviation weight (utility/min)",.06,0,.2,.01),
        range("A monetary cost ($)",3,0,12,.5),range("B monetary cost ($)",3,0,12,.5)],
      render([ma,mb,sa,sb,r,ca,cb]) {
        const values=[ma,mb].map((m,i)=>.08*m+r*[sa,sb][i]+.3*[ca,cb][i]);
        const probability=1/(1+Math.exp(values[0]-values[1]));
        return [`Reliability ratio ${fmt(r/.08,3)}. Illustrative logit probabilities ${pct(probability)} for A and ${pct(1-probability)} for B.`,
          table("Positive disutility converted to equivalent minutes",["Option","Mean time","Reliability min","Cost-equivalent min","Total generalized min","Utility"],
            ["A","B"].map((name,i)=>[name,[ma,mb][i],fmt(r*[sa,sb][i]/.08),fmt(.3*[ca,cb][i]/.08),fmt(values[i]/.08),fmt(-values[i])]))];
      }
    },
    feedback:{
      inputs:[range("Transit running time (min)",30,8,60),range("Transit headway (min)",10,2,30),
        range("Road capacity (veh/h)",2000,400,3500,50),range("Mode choice sensitivity (per min)",.15,.02,.65,.01),
        range("Damping weight",1,.05,1,.05),range("Feedback iterations",20,1,60)],
      render([running,headway,capacity,sensitivity,damping,iterations]) {
        const result=feedback({demand:2400,running,headway,capacity,sensitivity,damping,iterations});
        const last=result.history.at(-1);
        return [`Last iterate has ${fmt(last.q)} car trips/h with residual ${fmt(last.residual,3)}. The independently solved fixed point is ${fmt(result.target)} car trips/h.`,
          lineChart("Outer feedback iterations","Iteration","Car trips per hour",[
            {name:"Iterates",points:result.history.map(r=>[r.k,r.q])},
            {name:"Fixed point",points:[[0,result.target],[iterations,result.target]]}
          ],[0,iterations],[0,2400])+table("Selected outer iterations",["k","Auto trips","Transit trips","Current auto min","Desired auto trips","Absolute residual"],
            result.history.filter((r,i)=>i<5||i>=result.history.length-3).map(r=>[r.k,fmt(r.q),fmt(2400-r.q),fmt(r.auto),fmt(r.next),fmt(r.residual,3)]))+
          `<p class="caption">Fixed transit time is ${fmt(result.transit)} minutes; the final residual compares current demand with the undamped demand response.</p>`];
      }
    },
    random:{
      inputs:[range("Base car probability (%)",70,0,100),range("Scenario car probability (%)",65,0,100),seed(481)],
      render([base,updated,key]) {
        const values=compareDraws(key,250,100,base/100,updated/100);
        const stats=sample=>{
          const mean=sum(sample)/sample.length;
          return [fmt(mean*100,3),fmt(100*Math.sqrt(sum(sample.map(x=>(x-mean)**2))/(sample.length-1)),3)];
        };
        const u=.68;
        return [`With the shared draw 0.68, the first setting selects ${u<base/100?"auto":"transit"} and the second selects ${u<updated/100?"auto":"transit"}.`,
          table("100 comparisons, each with 250 travelers",["Draw rule","Mean share change (pp)","Sample SD (pp)"],[
            ["Shared entity-keyed draws",...stats(values.paired)],["Independent scenario draws",...stats(values.independent)]])+
          table("First five paired replications",["Replication","With reuse (pp)","With redrawing (pp)"],
            values.paired.slice(0,5).map((v,i)=>[i+1,fmt(v*100,2),fmt(values.independent[i]*100,2)]))];
      }
    },
    workplace:{
      inputs:[range("Jobs in A out of 200",100,0,200),select("Constrained assignment order",0,["Residents of A first","Residents of B first"]),seed(159)],
      render([jobsA,order,key]) {
        const jobs=[jobsA,200-jobsA], origins=[100,100];
        const fit=ipf(workSeed,origins,jobs);
        const choices=allocateWorkers(fit.table,origins,jobs,key,Boolean(order));
        return [`Jobs are ${jobs.join(" and ")}. Constrained allocation matches them. Independent draws give ${totals(choices.independent)[1].join(" and ")} assigned workers.`,
          matrixTable("Balanced expected workers",fit.table)+
          table("Conditional destination probabilities",["Residence","Work in A","Work in B"],
            fit.table.map((row,i)=>[labels[i],...row.map(x=>pct(x/100))]))+
          matrixTable("Independent simulation",choices.independent)+matrixTable("Capacity-limited simulation",choices.constrained)];
      }
    },
    architecture:{
      inputs:[select("Architecture",0,descriptions.map(d=>d.name))],
      render([index]) {
        const model=descriptions[index];
        return [model.name+" · "+model.evidence,
          `<ol class="schedule-process" aria-label="${model.name} sequence">${model.stages.map(([title,detail])=>
          `<li><strong>${title}</strong><span>${detail}</span></li>`).join("")}</ol>`];
      }
    },
    bus:{
      inputs:[range("Project road capacity (veh/h)",1500,500,2800,50),range("Project transit departures (veh/h)",6,2,30),
        range("Project bus running time (min)",20,8,55),range("Mode choice sensitivity (per min)",.15,.02,.65,.01)],
      render([capacity,frequency,running,sensitivity]) {
        const demand=2400;
        const base=feedback({demand,capacity:2000,running:30,headway:10,sensitivity,damping:1,iterations:0});
        const project=feedback({demand,capacity,running,headway:60/frequency,sensitivity,damping:1,iterations:0});
        const metrics=r=>[r.target,demand-r.target,100*(demand-r.target)/demand,r.targetAuto,r.transit,
          r.target*r.targetAuto/60,r.target*10,(r.target*r.targetAuto+(demand-r.target)*r.transit)/60];
        const before=metrics(base), after=metrics(project);
        return [`Transit gains ${fmt(after[1]-before[1])} trips/h. Auto time changes by ${fmt(after[3]-before[3])} minutes after demand adjusts.`,
          table("Deterministic fixed-point comparison",["Outcome","Base","Project","Change"],
            ["Auto trips/h","Transit trips/h","Transit share (%)","Auto minutes","Bus and wait minutes","Auto vehicle-hours",
              "Auto vehicle-kilometres","All passenger-hours"].map((name,i)=>[name,fmt(before[i]),fmt(after[i]),fmt(after[i]-before[i])]))+
          '<p class="caption">Fixed 2,400 person trips/h, one person per car, auto path length 10 km, and no transit capacity constraint. Bus times include regular-service waiting and exclude access time and fare differences.</p>'];
      }
    }
  });

  function inputMarkup({label,value,min,max,step,type,options},id) {
    const widget=options?`<select id="${id}">${options.map((option,i)=>
      `<option value="${i}"${i===value?" selected":""}>${option}</option>`).join("")}</select>`:
      `${type==="range"?`<output for="${id}" aria-hidden="true">${value}</output>`:""}
      <input id="${id}" type="${type}" value="${value}" min="${min}" max="${max}" step="${step}" required>`;
    return `<div class="choice-field"><label for="${id}">${label}</label>${widget}</div>`;
  }

  for(const element of document.querySelectorAll("[data-region-demo]")) {
    const key=element.dataset.regionDemo;
    const {inputs,render,animate}=demos[key];
    const controls=element.querySelector(".choice-controls");
    const status=element.querySelector(".choice-result");
    const display=element.querySelector(".choice-display");
    controls.innerHTML=inputs.map((input,i)=>inputMarkup(input,`regional-${key}-${i+1}`)).join("");
    const fields=[...controls.querySelectorAll("input,select")];
    function update() {
      const values=fields.map(field=>{
        const out=field.parentElement.querySelector("output");
        if(out) out.value=field.value;
        return Number(field.value);
      });
      if(fields.some(field=>!field.validity.valid)) {
        status.textContent="Enter values within the stated input ranges.";
        display.replaceChildren();
        return;
      }
      const [message,html]=render(values);
      status.textContent=message;
      display.innerHTML=html;
    }
    if(animate) {
      const button=document.createElement("button");
      button.type="button";
      button.className="control-button";
      button.textContent="Play updates";
      controls.append(button);
      const field=fields[0];
      let timer=null;
      function pause() {
        clearInterval(timer);
        timer=null;
        button.textContent="Play updates";
      }
      button.addEventListener("click",()=>{
        if(timer!==null) {pause();return;}
        if(Number(field.value)===Number(field.max)) field.value="0";
        button.textContent="Pause updates";
        update();
        timer=setInterval(()=>{
          field.value=String(Number(field.value)+1);
          update();
          if(Number(field.value)>=Number(field.max)) pause();
        },650);
      });
      document.addEventListener("visibilitychange",()=>{if(document.hidden) pause();});
    }
    controls.addEventListener("input",update);
    update();
  }
})();
