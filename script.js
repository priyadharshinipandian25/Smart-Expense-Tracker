// Moneta Finance App - client-side demo. For real security, use a backend.
const $ = id => document.getElementById(id);
const authPage=$("authPage"), appPage=$("appPage"), notifyBox=$("notifyBox");
const username=$("username"), password=$("password"), authMsg=$("authMsg");
const form=$("form"), text=$("text"), amount=$("amount"), transactionType=$("transactionType"), category=$("category"), paymentMode=$("paymentMode"), date=$("date"), submitBtn=$("submitBtn");
const list=$("list"), monthList=$("monthList"), adminList=$("adminList"), adminBtn=$("adminBtn");
const DATA_RESET_KEY="moneta_fresh_start_v1";
const ADMIN_USERNAME="admin";
// Change this password before first use. This is only a local demo login, not secure server authentication.
const ADMIN_PASSWORD="ChangeMe@123";
let currentUser="", currentRole="", users=[], transactions=[], categoryLimits={}, monthlyBudget=0, goal=0, editId=null;
let mainChart,categoryChart,monthMainChart,monthCategoryChart,yearChart,forecastChart;

function freshStartOnce(){
  if(localStorage.getItem(DATA_RESET_KEY)==="done") return;
  const keys=Object.keys(localStorage);
  keys.forEach(k=>{
    if(["users","transactions","categoryLimits","loggedIn","currentUser","currentRole","darkMode"].includes(k) ||
       k.startsWith("transactions_") || k.startsWith("categoryLimits_") || k.startsWith("finance_settings_")){
      localStorage.removeItem(k);
    }
  });
  localStorage.setItem(DATA_RESET_KEY,"done");
}
function readJSON(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback}catch{return fallback}}
function saveUsers(){localStorage.setItem("users",JSON.stringify(users))}
function userKey(prefix,user=currentUser){return `${prefix}_${encodeURIComponent(user)}`}
function getUserKey(user){return userKey("transactions",user)}
function saveCurrentTransactions(){if(currentUser)localStorage.setItem(getUserKey(currentUser),JSON.stringify(transactions))}
function getCurrentTransactions(){return currentUser?readJSON(getUserKey(currentUser),[]):[]}
function loadUserData(){
  transactions=getCurrentTransactions();
  categoryLimits=readJSON(userKey("categoryLimits"),{});
  const s=readJSON(userKey("finance_settings"),{});
  monthlyBudget=Number(s.monthlyBudget)||0; goal=Number(s.goal)||0;
}
function saveSettings(){if(currentUser)localStorage.setItem(userKey("finance_settings"),JSON.stringify({monthlyBudget,goal}))}
function notify(message,type="success"){
  if(!notifyBox){alert(message);return}
  const d=document.createElement("div");d.className=`notify ${type}`;d.textContent=message;notifyBox.appendChild(d);setTimeout(()=>d.remove(),3000);
}
function createAdminIfMissing(){
  users=readJSON("users",[]);
  if(!users.some(u=>u.username.toLowerCase()===ADMIN_USERNAME)){
    users.push({username:ADMIN_USERNAME,password:ADMIN_PASSWORD,role:"admin",blocked:false});
    saveUsers();
  }
}
function register(){
  const name=username.value.trim(), pass=password.value;
  if(!name||!pass){authMsg.textContent="Enter username and password";return}
  if(name.toLowerCase()===ADMIN_USERNAME){authMsg.textContent="This username is reserved";return}
  if(pass.length<6){authMsg.textContent="Password must be minimum 6 characters";return}
  if(users.some(u=>u.username.toLowerCase()===name.toLowerCase())){authMsg.textContent="Username already exists";return}
  users.push({username:name,password:pass,role:"user",blocked:false});saveUsers();
  authMsg.textContent="Account created. Please login.";password.value="";notify("User registered successfully");
}
function login(){
  const name=username.value.trim(),pass=password.value;
  const found=users.find(u=>u.username.toLowerCase()===name.toLowerCase()&&u.password===pass);
  if(!found){authMsg.textContent="Invalid login details";notify("Invalid login details","error");return}
  if(found.blocked){authMsg.textContent="This account has been blocked by admin";notify("Account blocked","error");return}
  currentUser=found.username;currentRole=found.role;
  localStorage.setItem("loggedIn","true");localStorage.setItem("currentUser",currentUser);localStorage.setItem("currentRole",currentRole);
  showApp();notify(`${currentRole.toUpperCase()} login successful`);
}
function logout(){
  localStorage.setItem("loggedIn","false");localStorage.removeItem("currentUser");localStorage.removeItem("currentRole");
  currentUser="";currentRole="";transactions=[];categoryLimits={};monthlyBudget=0;goal=0;
  appPage.classList.remove("is-visible");authPage.style.display="flex";authMsg.textContent="";password.value="";
  notify("Logout successful","warning");
}
function showApp(){
  currentUser=localStorage.getItem("currentUser")||"";currentRole=localStorage.getItem("currentRole")||"";
  const account=users.find(u=>u.username===currentUser);
  if(!currentUser||!account||account.blocked||account.role!==currentRole){logout();return}
  authPage.style.display="none";appPage.classList.add("is-visible");
  $("signedInUser").textContent=currentUser;
  adminBtn.hidden=currentRole!=="admin";
  loadUserData();showSection("dashboard");initializeApp();
}
function showSection(id){
  if(id==="adminPanel"&&currentRole!=="admin"){notify("Admin only access","error");id="dashboard"}
  document.querySelectorAll(".section").forEach(s=>{s.classList.remove("active");s.style.display="none"});
  const section=$(id);if(section){section.classList.add("active");section.style.display="block"}
  if(id==="adminPanel")loadAdminPanel();
}
function initializeApp(){loadUserData();updateUI();loadSavedSettings()}
function loadSavedSettings(){
  $("budgetAmount").textContent=monthlyBudget;$("goalDisplay").textContent=goal;
  $("budget").value=monthlyBudget||"";$("savingGoal").value=goal||"";
  updateSavingProgress(Number($("balance").textContent)||0);
  const first=Object.entries(categoryLimits)[0];
  $("limitText").textContent=first?`${first[0]} Limit: ₹${first[1]}`:"No limit set";
}
function clearInputs(){transactionType.value="";text.value="";amount.value="";category.value="";paymentMode.value="";date.value="";editId=null;submitBtn.textContent="Add Transaction"}
form.addEventListener("submit",e=>{
  e.preventDefault();
  if(!text.value.trim()||!amount.value||!transactionType.value||!category.value||!paymentMode.value||!date.value){notify("Please fill all fields","error");return}
  const n=Number(amount.value);if(!Number.isFinite(n)||n<=0){notify("Enter a valid positive amount","error");return}
  const signed=transactionType.value==="income"?n:-n;
  const duplicate=transactions.find(t=>t.text.toLowerCase()===text.value.trim().toLowerCase()&&t.amount===signed&&t.date===date.value&&t.id!==editId);
  if(duplicate){notify("Duplicate transaction detected","warning");return}
  const item={id:editId??Date.now(),text:text.value.trim(),amount:signed,category:category.value,paymentMode:paymentMode.value,date:date.value};
  if(editId===null){transactions.push(item);notify("Transaction added")}else{transactions=transactions.map(t=>t.id===editId?item:t);notify("Transaction updated")}
  saveCurrentTransactions();clearInputs();updateUI();checkBudget();checkCategoryLimit(item.category);
});
function getFilteredTransactions(){
  const q=$("search").value.toLowerCase();
  return transactions.filter(t=>(t.text.toLowerCase().includes(q)||t.category.toLowerCase().includes(q)||t.paymentMode.toLowerCase().includes(q))&&
    ($("filter").value==="all"||($("filter").value==="income"&&t.amount>0)||($("filter").value==="expense"&&t.amount<0))&&
    (!$("fromDate").value||t.date>=$("fromDate").value)&&(!$("toDate").value||t.date<=$("toDate").value)&&
    ($("categoryFilter").value==="all"||t.category===$("categoryFilter").value)&&($("paymentFilter").value==="all"||t.paymentMode===$("paymentFilter").value));
}
function showTransactions(){
  list.innerHTML="";const data=getFilteredTransactions();
  if(!data.length){const li=document.createElement("li");li.textContent="No transactions found";list.appendChild(li);return}
  data.forEach(t=>{
    const li=document.createElement("li");if(t.amount<0)li.classList.add("expense");
    const strong=document.createElement("strong");strong.textContent=t.text;li.appendChild(strong);
    [formatMoney(t.amount),t.category,t.paymentMode,t.date].forEach(v=>{const s=document.createElement("span");s.textContent=v;li.appendChild(s)});
    const eb=document.createElement("button");eb.className="edit-btn";eb.textContent="Edit";eb.onclick=()=>editTransaction(t.id);
    const db=document.createElement("button");db.className="delete-btn";db.textContent="X";db.onclick=()=>deleteTransaction(t.id);
    li.append(eb,db);list.appendChild(li);
  });
}
function formatMoney(v){return "₹"+Number(v).toLocaleString("en-IN")}
function totals(data=transactions){const inc=data.filter(t=>t.amount>0).reduce((s,t)=>s+t.amount,0);const exp=data.filter(t=>t.amount<0).reduce((s,t)=>s+Math.abs(t.amount),0);return{inc,exp,bal:inc-exp}}
function getTopCategory(data){const cats={};data.forEach(t=>{if(t.amount<0)cats[t.category]=(cats[t.category]||0)+Math.abs(t.amount)});return Object.keys(cats).sort((a,b)=>cats[b]-cats[a])[0]||"None"}
function updateDashboard(){
  const {inc,exp,bal}=totals();$("income").textContent=inc;$("expense").textContent=exp;$("balance").textContent=bal;
  const ex=transactions.filter(t=>t.amount<0);$("highestExpense").textContent=ex.length?Math.max(...ex.map(t=>Math.abs(t.amount))):0;
  $("averageExpense").textContent=ex.length?(exp/ex.length).toFixed(2):0;$("totalTransactions").textContent=transactions.length;$("topCategory").textContent=getTopCategory(transactions);updateSavingProgress(bal);
}
function editTransaction(id){
  const t=transactions.find(x=>x.id===id);if(!t)return;
  text.value=t.text;amount.value=Math.abs(t.amount);transactionType.value=t.amount>0?"income":"expense";category.value=t.category;paymentMode.value=t.paymentMode;date.value=t.date;
  editId=id;submitBtn.textContent="Update Transaction";showSection("transactions");
}
function deleteTransaction(id){transactions=transactions.filter(t=>t.id!==id);saveCurrentTransactions();updateUI();notify("Transaction deleted","warning")}
function clearAll(){if(confirm("Delete all transactions for this account?")){transactions=[];saveCurrentTransactions();updateUI();notify("Your transactions cleared","warning")}}
function updateUI(){showTransactions();updateDashboard();updateCharts()}
function chartOptions(){return{responsive:true,maintainAspectRatio:true}}
function updateCharts(){
  if(typeof Chart==="undefined")return;
  const {inc,exp}=totals();if(mainChart)mainChart.destroy();
  mainChart=new Chart($("mainChart"),{type:"doughnut",data:{labels:["Income","Expense"],datasets:[{data:[inc,exp],backgroundColor:["#00C853","#FF5722"]}]},options:chartOptions()});
  const cats={};transactions.forEach(t=>{if(t.amount<0)cats[t.category]=(cats[t.category]||0)+Math.abs(t.amount)});
  if(categoryChart)categoryChart.destroy();categoryChart=new Chart($("categoryChart"),{type:"bar",data:{labels:Object.keys(cats),datasets:[{label:"Expense",data:Object.values(cats),backgroundColor:["#2563EB","#7C3AED","#06B6D4","#F59E0B","#EF4444","#16A34A","#EC4899","#14B8A6"],borderRadius:10}]},options:chartOptions()});
}
function showMonthDashboard(){
  const m=$("monthFilter").value;if(!m){notify("Select month","error");return}
  const data=transactions.filter(t=>t.date.startsWith(m)),{inc,exp,bal}=totals(data);
  $("monthIncome").textContent=inc;$("monthExpense").textContent=exp;$("monthBalance").textContent=bal;$("monthTopCategory").textContent=getTopCategory(data);
  monthList.innerHTML="";if(!data.length){const li=document.createElement("li");li.textContent="No transactions found for this month";monthList.appendChild(li)}
  data.forEach(t=>{const li=document.createElement("li");if(t.amount<0)li.classList.add("expense");[t.text,formatMoney(t.amount),t.category,t.paymentMode,t.date].forEach((v,i)=>{const el=document.createElement(i===0?"strong":"span");el.textContent=v;li.appendChild(el)});monthList.appendChild(li)});
  if(typeof Chart!=="undefined"){
    if(monthMainChart)monthMainChart.destroy();monthMainChart=new Chart($("monthMainChart"),{type:"doughnut",data:{labels:["Income","Expense"],datasets:[{data:[inc,exp],backgroundColor:["#22c55e","#ef4444"]}]},options:chartOptions()});
    const cats={};data.forEach(t=>{if(t.amount<0)cats[t.category]=(cats[t.category]||0)+Math.abs(t.amount)});
    if(monthCategoryChart)monthCategoryChart.destroy();monthCategoryChart=new Chart($("monthCategoryChart"),{type:"bar",data:{labels:Object.keys(cats),datasets:[{label:"Expense",data:Object.values(cats),backgroundColor:"#2563eb"}]},options:chartOptions()});
  }notify("Month dashboard generated");
}
function showYearDashboard(){
  const year=$("yearInput").value;if(!year){notify("Enter year","error");return}
  const data=transactions.filter(t=>t.date.startsWith(String(year))),mi=Array(12).fill(0),me=Array(12).fill(0);
  data.forEach(t=>{const i=Number(t.date.slice(5,7))-1;if(i>=0&&i<12){if(t.amount>0)mi[i]+=t.amount;else me[i]+=Math.abs(t.amount)}});
  const inc=mi.reduce((a,b)=>a+b,0),exp=me.reduce((a,b)=>a+b,0);$("yearIncome").textContent=inc;$("yearExpense").textContent=exp;$("yearBalance").textContent=inc-exp;
  const max=Math.max(...me),idx=me.indexOf(max);$("highestMonth").textContent=max?getMonthName(idx):"None";
  if(typeof Chart!=="undefined"){if(yearChart)yearChart.destroy();yearChart=new Chart($("yearChart"),{type:"line",data:{labels:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],datasets:[{label:"Income",data:mi,borderColor:"#22c55e"},{label:"Expense",data:me,borderColor:"#ef4444"}]},options:chartOptions()})}notify("Year dashboard generated");
}
function getMonthName(i){return["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]}
function runAIPrediction(){
  const byMonth={};transactions.forEach(t=>{if(t.amount<0)byMonth[t.date.slice(0,7)]=(byMonth[t.date.slice(0,7)]||0)+Math.abs(t.amount)});
  const vals=Object.values(byMonth);if(!vals.length){notify("Not enough data for prediction","warning");return}
  const avg=vals.reduce((a,b)=>a+b,0)/vals.length,last=vals[vals.length-1],pred=Math.round((avg+last)/2);
  $("predictedExpense").textContent=pred;$("recommendedSaving").textContent=Math.round(pred*.2);
  if(pred>avg*1.3){$("riskLevel").textContent="High";$("aiAction").textContent="Reduce Expense"}else if(pred>avg){$("riskLevel").textContent="Medium";$("aiAction").textContent="Monitor Spending"}else{$("riskLevel").textContent="Low";$("aiAction").textContent="Good"}
  $("suggestionList").innerHTML="";[`Next month expected expense is ₹${pred}.`,`${getTopCategory(transactions)} category spending is high. Try reducing it by 15% to 20%.`,`Recommended saving amount is ₹${Math.round(pred*.2)}.`,"Avoid duplicate or unnecessary transactions.","Use month-wise dashboard to compare spending patterns."].forEach(s=>{const li=document.createElement("li");li.textContent=s;$("suggestionList").appendChild(li)});
  if(typeof Chart!=="undefined"){if(forecastChart)forecastChart.destroy();forecastChart=new Chart($("forecastChart"),{type:"line",data:{labels:[...vals.map((_,i)=>"M"+(i+1)),"Next"],datasets:[{label:"Expense Forecast",data:[...vals,pred],borderColor:"#7c3aed"}]},options:chartOptions()})}notify("AI prediction completed");
}
function downloadCSVFile(data,filename){
  const esc=v=>`"${String(v??"").replace(/"/g,'""')}"`;let csv=["Description,Amount,Category,Payment Mode,Date",...data.map(t=>[t.text,t.amount,t.category,t.paymentMode,t.date].map(esc).join(","))].join("\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);notify("CSV downloaded");
}
function downloadAllCSV(){downloadCSVFile(transactions,"all-transactions.csv")}
function downloadMonthCSV(){const m=$("monthFilter").value;if(!m){notify("Select month first","error");return}downloadCSVFile(transactions.filter(t=>t.date.startsWith(m)),`month-report-${m}.csv`)}
function createPDF(data,title,filename,month=""){
  if(!window.jspdf){notify("PDF library unavailable","error");return}
  const {jsPDF}=window.jspdf,doc=new jsPDF(),{inc,exp,bal}=totals(data);doc.setFontSize(18);doc.text(title,20,20);doc.setFontSize(11);
  doc.text("User: "+currentUser,20,33);if(month)doc.text("Month: "+month,20,42);
  doc.text("Income: Rs. "+inc,20,52);doc.text("Expense: Rs. "+exp,20,62);doc.text("Balance: Rs. "+bal,20,72);
  let y=88;data.forEach(t=>{if(y>280){doc.addPage();y=20}doc.text(`${t.text} | ${t.amount} | ${t.category} | ${t.date}`.slice(0,100),15,y);y+=8});doc.save(filename);notify("PDF downloaded");
}
function downloadAllPDF(){createPDF(transactions,"AI Smart Finance - Full Report","full-finance-report.pdf")}
function downloadMonthPDF(){const m=$("monthFilter").value;if(!m){notify("Select month first","error");return}const d=transactions.filter(t=>t.date.startsWith(m));if(!d.length){notify("No data found","warning");return}createPDF(d,"AI Smart Finance - Monthly Report",`month-report-${m}.pdf`,m)}
function setBudget(){const v=Number($("budget").value);if(!v||v<0){notify("Enter valid budget","error");return}monthlyBudget=v;saveSettings();$("budgetAmount").textContent=v;$("budget").value="";notify("Budget saved")}
function checkBudget(){const exp=totals().exp;if(monthlyBudget>0&&exp>monthlyBudget)notify("Budget exceeded","warning")}
function setSavingGoal(){const v=Number($("savingGoal").value);if(!v||v<0){notify("Enter valid savings goal","error");return}goal=v;saveSettings();$("goalDisplay").textContent=v;$("savingGoal").value="";updateSavingProgress(Number($("balance").textContent));notify("Savings goal saved")}
function updateSavingProgress(bal){if(goal<=0){$("progressBar").style.width="0%";$("savingText").textContent="Savings progress: 0%";return}const p=Math.max(0,Math.min(100,bal/goal*100));$("progressBar").style.width=p+"%";$("savingText").textContent="Savings progress: "+p.toFixed(1)+"%"}
function setCategoryLimit(){const c=$("limitCategory").value,v=Number($("limitAmount").value);if(!c||!v||v<0){notify("Select category and valid limit","error");return}categoryLimits[c]=v;localStorage.setItem(userKey("categoryLimits"),JSON.stringify(categoryLimits));$("limitText").textContent=`${c} Limit: ₹${v}`;$("limitCategory").value="";$("limitAmount").value="";notify("Category limit saved")}
function checkCategoryLimit(cat){const lim=categoryLimits[cat];if(!lim)return;const sum=transactions.filter(t=>t.category===cat&&t.amount<0).reduce((a,t)=>a+Math.abs(t.amount),0);if(sum>lim)notify(`${cat} limit exceeded`,"warning")}
function backupData(){const payload={user:currentUser,transactions,categoryLimits,settings:{monthlyBudget,goal}};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="finance-backup.json";a.click();URL.revokeObjectURL(url);notify("Backup downloaded")}
function restoreData(){
  const file=$("restoreFile").files[0];if(!file){notify("Choose backup file","error");return}
  const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(reader.result);if(!Array.isArray(d.transactions)||typeof d.transactions!=="object")throw Error("Invalid backup");transactions=d.transactions;categoryLimits=d.categoryLimits||{};monthlyBudget=Number(d.settings?.monthlyBudget)||0;goal=Number(d.settings?.goal)||0;saveCurrentTransactions();localStorage.setItem(userKey("categoryLimits"),JSON.stringify(categoryLimits));saveSettings();updateUI();loadSavedSettings();notify("Data restored")}catch(e){notify("Invalid backup file","error")}};reader.readAsText(file);
}
function loadAdminPanel(){
  if(currentRole!=="admin"){
    notify("Admin only access","error");
    showSection("dashboard");
    return;
  }

  users=readJSON("users",[]);
  let ai=0,ae=0,records=0;
  adminList.innerHTML="";

  users.forEach(u=>{
    const data=readJSON(getUserKey(u.username),[]);
    const {inc,exp}=totals(data);

    ai+=inc;
    ae+=exp;
    records+=data.length;

    const li=document.createElement("li");
    li.className="admin-user-row";

    const name=document.createElement("strong");
    name.textContent=u.username;

    const role=document.createElement("span");
    role.textContent=u.role;

    const state=document.createElement("span");
    state.className=u.blocked?"status-blocked":"status-active";
    state.textContent=u.blocked?"Blocked":"Active";

    const income=document.createElement("span");
    income.textContent=`Income ${formatMoney(inc)}`;

    const expense=document.createElement("span");
    expense.textContent=`Expense ${formatMoney(exp)}`;

    const record=document.createElement("span");
    record.textContent=`Records ${data.length}`;

    li.append(name,role,state,income,expense,record);

    if(u.role!=="admin"){

      const actions=document.createElement("div");
      actions.className="admin-actions";

      const toggle=document.createElement("button");
      toggle.textContent=u.blocked?"Unblock":"Block";
      toggle.className=u.blocked?"":"edit-btn";
      toggle.onclick=()=>adminToggleBlock(u.username);

      const remove=document.createElement("button");
      remove.textContent="Remove";
      remove.className="delete-btn";
      remove.onclick=()=>adminRemoveUser(u.username);

      actions.append(remove,toggle);
      li.appendChild(actions);
    }

    adminList.appendChild(li);
  });

  $("adminUsers").textContent=users.filter(u=>u.role==="user").length;
  $("adminIncome").textContent=ai;
  $("adminExpense").textContent=ae;
  $("adminRecords").textContent=records;
}
function adminAddUser(){
  if(currentRole!=="admin")return;
  const name=$("newUsername").value.trim(),pass=$("newPassword").value;
  if(!name||!pass||pass.length<6){notify("Enter username and password (minimum 6 characters)","error");return}
  if(name.toLowerCase()===ADMIN_USERNAME||users.some(u=>u.username.toLowerCase()===name.toLowerCase())){notify("Username already exists or is reserved","error");return}
  users.push({username:name,password:pass,role:"user",blocked:false});saveUsers();$("newUsername").value="";$("newPassword").value="";loadAdminPanel();notify("User added");
}
function adminToggleBlock(name){
  if(currentRole!=="admin")return;const u=users.find(x=>x.username===name&&x.role==="user");if(!u)return;u.blocked=!u.blocked;saveUsers();loadAdminPanel();notify(u.blocked?"User blocked":"User unblocked");
}
function adminRemoveUser(name){
  if(currentRole!=="admin"||name===currentUser)return;
  if(!confirm(`Remove user "${name}" and their saved data?`))return;
  users=users.filter(u=>u.username!==name);saveUsers();
  [getUserKey(name),userKey("categoryLimits",name),userKey("finance_settings",name)].forEach(k=>localStorage.removeItem(k));
  loadAdminPanel();notify("User removed","warning");
}
function applySavedTheme(){document.body.classList.toggle("dark",localStorage.getItem("darkMode")==="true")}
function toggleDarkMode(){const on=document.body.classList.toggle("dark");localStorage.setItem("darkMode",String(on));notify(on?"Dark mode enabled":"Light mode enabled")}
function startVoiceInput(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){notify("Voice input Chrome browser-la support aagum","error");return}
  const rec=new SR();rec.lang="en-IN";rec.continuous=false;rec.interimResults=false;rec.onstart=()=>notify("Listening... speak now");rec.onresult=e=>fillVoiceData(e.results[0][0].transcript.toLowerCase());rec.onerror=e=>notify("Voice error: "+e.error,"error");rec.start();
}
function fillVoiceData(v){
  const m=v.match(/\d+(?:\.\d+)?/);if(!m){notify("Amount detect aagala. Example: Food expense 500","error");return}
  const n=Number(m[0]),inc=/income|salary|earned|received|credit/.test(v);amount.value=n;transactionType.value=inc?"income":"expense";
  const categories=[["salary","Salary"],["income","Salary"],["food","Food"],["hotel","Food"],["restaurant","Food"],["travel","Travel"],["bus","Travel"],["train","Travel"],["petrol","Travel"],["shopping","Shopping"],["dress","Shopping"],["bill","Bills"],["electricity","Bills"],["recharge","Bills"],["education","Education"],["college","Education"],["fees","Education"],["medical","Medical"],["hospital","Medical"],["medicine","Medical"],["rent","Rent"],["emi","EMI"],["loan","EMI"]];
  category.value=(categories.find(([k])=>v.includes(k))||["","Other"])[1];
  paymentMode.value=/upi|gpay|phonepe|paytm/.test(v)?"UPI":/card/.test(v)?"Card":/net banking|bank/.test(v)?"Net Banking":"Cash";
  text.value=v.replace(m[0],"").trim().split(/\s+/).slice(0,4).join(" ")||category.value;date.valueAsDate=new Date();notify("Voice data filled. Click Add Transaction");
}
function applySearchListeners(){["search"].forEach(id=>$(id).addEventListener("input",showTransactions));["filter","fromDate","toDate","categoryFilter","paymentFilter"].forEach(id=>$(id).addEventListener("change",showTransactions))}
freshStartOnce();users=readJSON("users",[]);createAdminIfMissing();applySavedTheme();applySearchListeners();
if(localStorage.getItem("loggedIn")==="true")showApp();
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(e=>console.error("Service worker:",e)))}
let deferredInstallPrompt=null;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstallPrompt=e});
async function installApp(){if(!deferredInstallPrompt){alert("Install is available in a supported browser using HTTPS or localhost.");return}deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null}
