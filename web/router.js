'use strict';
const ClairRoute = (() => {
  const tasks = {
    code: ['Programmation', 'LiveCodeBench', [35, 60, 78]],
    math: ['Mathématiques', 'AIME 2025', [35, 65, 85]],
    science: ['Raisonnement scientifique', 'GPQA Diamond', [45, 65, 78]],
    text: ['Rédaction sous consignes', 'IFBench', [30, 45, 60]],
    long: ['Analyse de document long', 'AA-LCR', [35, 50, 65]],
    vision: ['Raisonnement visuel', 'MMMU-Pro', [35, 50, 65]],
    tools: ['Outils de télécom', 'τ²-Bench Telecom', [35, 55, 70]]
  };
  const levels = ['Simple','Intermédiaire','Avancé'];
  const patterns = {
    code: /\b(python|javascript|typescript|html|css|code|coder|programmer|website|site web|site vitrine|site internet|site de|site simple|site complexe|page web|web page|webpage|site sophistiqu\w*|application|app web|web app|debug|debogue|fonction python|algorithme|api rest|boutique en ligne|landing page|implement|sql|react)\b/,
    math: /\b(equation|integral\w*|derivee|algebr\w*|theorem\w*|probabilit\w*|factoris\w*|math\w*|polyn[oô]me|geometr\w*|calcule|solve|calculate)\b|\d\s*[+*/=]\s*\d/,
    science: /\b(scien\w*|physique|physics|chimie|chemistry|energie cinetique|photosynth\w*|biolog\w*|gravitat\w*|thermodynam\w*|hypothese experimentale|temperature|mecanique quantique)\b/,
    text: /\b(redig\w*|ecris|write|rewrite|draft|translate|tradui\w*|reformul\w*|email|courriel|resume|summariz\w*|lettre|poeme|article|scenario|script video|video script|summary|synthese)\b/,
    long: /\b(document long|long document|long report|rapport de \d+ pages|document de \d+ pages|contrat de \d+ pages|\d+[- ]page report|chapitres|annexes|long contexte)\b/,
    vision: /\b(image|photo|photograph\w*|diagram\w*|graphique|chart|picture|schema)\b/,
    tools: /\b(telecom\w*|forfait mobile|abonnement mobile|mobile plan|telephonie|facture mobile)\b/
  };
  const priority=['tools','long','code','vision','science','math','text'];
  function normalise(value) {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  }
  function classify(prompt) {
    const p=normalise(prompt);
    const media=/\b(video|image|animation|film|photo)\b/.test(p);
    const create=/\b(gener\w*|cre[ez]\w*|realise\w*|produce|make|create|dessin\w*|render)\b/.test(p);
    const textOnly=/\b(scenario|storyboard|script|legende|caption|prompt|description)\b/.test(p);
    const software=patterns.code.test(p);
    if(media && create && !textOnly && !software) return {task:null,reason:'La génération de médias exige des mesures spécifiques aux générateurs d’images ou de vidéos.'};
    const hits=priority.filter(k=>patterns[k].test(p));
    const task=(media && textOnly && !software && !hits.includes('long')) ? 'text' : hits[0];
    if(!task) return {task:null,reason:'Famille incertaine. Précise la tâche ou choisis sa famille.'};
    const signals = [
      /\b(authentification|authentication|login|connexion)\b/,
      /\b(paiement|payment|stripe|checkout)\b/,
      /\b(database|base de donnees|persistance|persist\w*|panier|cart)\b/,
      /\b(distribu\w*|concurren\w*|optimis\w*|optimiz\w*)\b/,
      /\b(demontr\w*|prouv\w*|prove|proof|multi.etape\w*|multi.step|compare\w*|justifi\w*)\b/
    ];
    const count=signals.filter(re=>re.test(p)).length;
    const advanced=/\b(complex\w*|sophistiqu\w*|advanced|avance\w*|sophisticated)\b/.test(p);
    const level=advanced || count>=2 ? 2 : count===1 || task==='long' ? 1 : 0;
    return {task,level,hits};
  }
  function positiveMedian(candidates, field) {
    const values=candidates.map(row=>row[field]).filter(value=>value>0).sort((a,b)=>a-b);
    if(!values.length) return 1;  // Tous les candidats ont une valeur nulle.
    const middle=Math.floor(values.length/2);
    return values.length%2 ? values[middle] : (values[middle-1]+values[middle])/2;
  }
  function rank(rows,{task,tokens,threshold,water}) {
    if(!tasks[task]) throw new Error('Famille inconnue.');
    if(![300,1000,1500,2000].includes(tokens) || !Number.isFinite(threshold) || threshold<0 || threshold>100 || (water!=null && (!Number.isFinite(water) || water<0))) throw new Error('Contraintes invalides.');
    const sized=rows.filter(r=>r.tokens===tokens);
    const qualified=sized.filter(r=>Number.isFinite(r[task]) && r[task]>=threshold);
    const matches=qualified.filter(r=>Number.isFinite(r.ml) && r.ml>=0 && Number.isFinite(r.wh) && r.wh>=0 && (water==null || r.ml<=water));
    const scaleWh=positiveMedian(matches,'wh');
    const scaleMl=positiveMedian(matches,'ml');
    // Les clients API qui fournissent un plafond explicite gardent leur politique.
    const impact=r=>water==null ? r.wh/scaleWh + r.ml/scaleMl : r.wh;
    matches.sort((a,b)=>impact(a)-impact(b) || a.wh-b.wh || a.ml-b.ml || b[task]-a[task] || a.model.localeCompare(b.model));
    const reason=!sized.length?'Aucun profil pour cette longueur.':!qualified.length?'Aucun score disponible au-dessus du seuil.':!matches.length?(water==null?'Aucune estimation complète pour ces candidats.':'Aucun candidat avec des estimations complètes sous le plafond choisi.'):'';
    return {matches,reason,eligible:qualified.length};
  }
  function compareQuality(selected, reference, meetsSuggested) {
    if(!selected || !reference) return 'unknown';
    if(!meetsSuggested) return 'quality';
    const energy=selected.wh-reference.wh, water=selected.ml-reference.ml;
    if(energy<=0 && water<=0) return 'sobriety';
    if(energy>=0 && water>=0) return 'high';
    return 'tradeoff';
  }
  function recommend(rows,request) {
    if(typeof request.prompt!=='string' || !request.prompt.trim() || request.prompt.length>12000) throw new Error('Saisis un prompt de 1 à 12 000 caractères.');
    const detected=classify(request.prompt);
    const task=request.task || detected.task;
    if(!task) return {matches:[],reason:detected.reason,detected};
    if(!tasks[task]) throw new Error('Famille inconnue.');
    const level=request.level ?? detected.level ?? 0;
    if(!Number.isInteger(level) || level<0 || level>2) throw new Error('Difficulté invalide.');
    const options={task,tokens:request.tokens ?? [300,1000,1500][level],threshold:request.threshold ?? tasks[task][2][level],water:request.water ?? null};
    return {detected,level,...options,...rank(rows,options)};
  }
  return {tasks,levels,classify,rank,recommend,compareQuality};
})();
if(typeof module!=='undefined') module.exports=ClairRoute;
