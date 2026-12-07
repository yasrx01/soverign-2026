/* SOVEREIGN 2026 — baseline world data (scenario start: 1 January 2026).
 * Figures are game-balanced approximations of real-world 2025/26 values (nominal GDP in USD bn,
 * military power as a 0–100 index, stability 0–100). Edit freely to tune the scenario. */
window.S26 = window.S26 || {};

(function () {
  // CODE | Head of State | Head of Government ('' = same) | Government | Stability | Military | GDP bn | Growth %
  const TABLE = `
USA|President Donald Trump||Federal presidential republic|58|100|30500|1.9
CHN|President Xi Jinping|Premier Li Qiang|One-party socialist state (CCP)|70|84|19200|4.6
RUS|President Vladimir Putin|PM Mikhail Mishustin|Authoritarian federal semi-presidential republic|55|78|2100|0.8
IND|President Droupadi Murmu|PM Narendra Modi|Federal parliamentary republic|64|70|4200|6.4
GBR|King Charles III|PM Keir Starmer|Constitutional monarchy, parliamentary|62|58|3800|1.2
FRA|President Emmanuel Macron|PM Sébastien Lecornu|Semi-presidential republic|50|58|3300|0.8
DEU|President Frank-Walter Steinmeier|Chancellor Friedrich Merz|Federal parliamentary republic|63|50|4700|0.6
JPN|Emperor Naruhito|PM Sanae Takaichi|Constitutional monarchy, parliamentary|72|57|4200|0.8
ITA|President Sergio Mattarella|PM Giorgia Meloni|Parliamentary republic|62|48|2400|0.6
CAN|King Charles III|PM Mark Carney|Federal parliamentary constitutional monarchy|70|32|2300|1.3
BRA|President Luiz Inácio Lula da Silva||Federal presidential republic|56|45|2300|2.2
KOR|President Lee Jae-myung|PM Kim Min-seok|Presidential republic|64|60|1800|1.6
AUS|King Charles III|PM Anthony Albanese|Federal parliamentary constitutional monarchy|76|40|1800|1.8
ESP|King Felipe VI|PM Pedro Sánchez|Constitutional monarchy, parliamentary|60|38|1800|2.5
MEX|President Claudia Sheinbaum||Federal presidential republic|52|30|1900|1.0
IDN|President Prabowo Subianto||Presidential republic|60|38|1400|5.0
TUR|President Recep Tayyip Erdoğan||Presidential republic|50|52|1400|3.2
NLD|King Willem-Alexander|PM Dick Schoof (caretaker)|Constitutional monarchy, parliamentary|68|30|1300|1.4
SAU|King Salman bin Abdulaziz|Crown Prince & PM Mohammed bin Salman|Absolute monarchy|70|40|1100|3.5
CHE|Federal Council (Pres. Guy Parmelin)||Federal directorial republic|88|22|950|1.2
POL|President Karol Nawrocki|PM Donald Tusk|Parliamentary republic|66|42|980|3.3
TWN|President Lai Ching-te|Premier Cho Jung-tai|Semi-presidential republic|66|38|800|3.0
BEL|King Philippe|PM Bart De Wever|Federal constitutional monarchy|64|24|680|1.0
SWE|King Carl XVI Gustaf|PM Ulf Kristersson|Constitutional monarchy, parliamentary|74|30|620|1.6
IRL|President Catherine Connolly|Taoiseach Micheál Martin|Parliamentary republic|80|10|600|3.0
ARG|President Javier Milei||Federal presidential republic|48|25|680|4.0
ISR|President Isaac Herzog|PM Benjamin Netanyahu|Parliamentary republic|46|54|580|2.5
ARE|President Mohamed bin Zayed|PM Mohammed bin Rashid|Federal absolute monarchy|82|32|550|4.5
SGP|President Tharman Shanmugaratnam|PM Lawrence Wong|Parliamentary republic|90|28|560|2.5
AUT|President Alexander Van der Bellen|Chancellor Christian Stocker|Federal parliamentary republic|72|18|530|0.9
NOR|King Harald V|PM Jonas Gahr Støre|Constitutional monarchy, parliamentary|84|26|500|1.5
THA|King Vajiralongkorn|PM Anutin Charnvirakul|Constitutional monarchy, parliamentary|50|30|550|2.0
PHL|President Ferdinand Marcos Jr.||Presidential republic|55|25|500|5.6
VNM|General Secretary Tô Lâm (State Pres. Lương Cường)|PM Phạm Minh Chính|One-party socialist state (CPV)|68|33|490|6.8
BGD|President Mohammed Shahabuddin|Chief Adviser Muhammad Yunus (interim)|Parliamentary republic (interim gov.)|38|24|470|4.0
IRN|Supreme Leader Ali Khamenei|President Masoud Pezeshkian|Islamic theocratic republic|36|45|340|0.5
MYS|King Sultan Ibrahim|PM Anwar Ibrahim|Federal constitutional elective monarchy|64|22|440|4.4
NGA|President Bola Tinubu||Federal presidential republic|36|26|190|3.4
EGY|President Abdel Fattah el-Sisi|PM Mostafa Madbouly|Presidential republic (authoritarian)|46|42|350|4.0
ZAF|President Cyril Ramaphosa||Parliamentary republic|46|24|420|1.1
COL|President Gustavo Petro||Presidential republic|46|28|420|2.5
PAK|President Asif Ali Zardari|PM Shehbaz Sharif|Federal parliamentary republic|40|50|410|3.0
DNK|King Frederik X|PM Mette Frederiksen|Constitutional monarchy, parliamentary|82|22|430|2.0
ROU|President Nicușor Dan|PM Ilie Bolojan|Semi-presidential republic|56|24|400|1.0
CHL|President Gabriel Boric||Presidential republic|58|22|350|2.4
CZE|President Petr Pavel|PM Andrej Babiš|Parliamentary republic|66|22|350|2.0
FIN|President Alexander Stubb|PM Petteri Orpo|Parliamentary republic|80|28|300|1.0
PRT|President Marcelo Rebelo de Sousa|PM Luís Montenegro|Semi-presidential republic|72|18|310|1.9
KAZ|President Kassym-Jomart Tokayev|PM Olzhas Bektenov|Presidential republic (authoritarian)|60|22|290|5.5
PER|President José Jerí (interim)||Presidential republic|38|18|300|3.0
IRQ|President Abdul Latif Rashid|PM Mohammed Shia al-Sudani|Federal parliamentary republic|40|28|270|1.5
NZL|King Charles III|PM Christopher Luxon|Constitutional monarchy, parliamentary|80|14|260|1.0
GRC|President Konstantinos Tasoulas|PM Kyriakos Mitsotakis|Parliamentary republic|62|30|260|2.1
QAT|Emir Tamim bin Hamad Al Thani|PM Mohammed bin Abdulrahman|Absolute monarchy|84|20|220|2.8
DZA|President Abdelmadjid Tebboune|PM Sifi Ghrieb|Presidential republic|54|36|270|3.0
HUN|President Tamás Sulyok|PM Viktor Orbán|Parliamentary republic|58|20|240|0.8
UKR|President Volodymyr Zelensky|PM Yulia Svyrydenko|Semi-presidential republic (wartime)|44|50|200|2.0
KWT|Emir Mishal Al-Ahmad Al-Jaber|PM Ahmad Al-Abdullah|Constitutional emirate|72|18|160|2.5
ETH|President Taye Atske Selassie|PM Abiy Ahmed|Federal parliamentary republic|34|30|130|7.0
MAR|King Mohammed VI|PM Aziz Akhannouch|Constitutional monarchy|62|28|165|3.6
VEN|President Nicolás Maduro||Presidential republic (authoritarian)|26|20|80|0.5
UZB|President Shavkat Mirziyoyev|PM Abdulla Aripov|Presidential republic (authoritarian)|62|18|115|6.0
PRK|Supreme Leader Kim Jong Un|Premier Pak Thae-song|One-party totalitarian state (WPK)|60|40|30|1.0
CUB|President Miguel Díaz-Canel|PM Manuel Marrero Cruz|One-party socialist state (PCC)|30|14|40|-1.5
SYR|President Ahmed al-Sharaa||Transitional presidential government|28|14|25|1.0
AFG|Supreme Leader Hibatullah Akhundzada|PM Mohammad Hassan Akhund|Islamic emirate (Taliban)|30|14|17|2.0
MMR|Senior Gen. Min Aung Hlaing||Military junta (civil war)|16|20|65|-1.0
SDN|Gen. Abdel Fattah al-Burhan|PM Kamil Idris|Military-led transitional council (civil war)|10|16|30|-6.0
SDS|President Salva Kiir||Presidential republic|16|8|6|-2.0
YEM|PLC Chair Rashad al-Alimi|PM Salem bin Breik|Divided (gov. vs Houthi control)|10|12|17|-1.0
LBY|Presidential Council (Mohamed al-Menfi)|PM Abdul Hamid Dbeibah (GNU)|Divided transitional government|24|12|50|2.0
SOM|President Hassan Sheikh Mohamud|PM Hamza Abdi Barre|Federal parliamentary republic|16|8|12|3.5
HTI|Transitional Presidential Council|PM Alix Didier Fils-Aimé|Transitional government|8|2|25|-2.0
MLI|President Assimi Goïta||Military junta (AES)|24|12|23|4.0
BFA|President Ibrahim Traoré||Military junta (AES)|22|10|22|4.0
NER|President Abdourahamane Tchiani||Military junta (AES)|28|10|19|6.0
PSX|President Mahmoud Abbas|PM Mohammad Mustafa|Palestinian Authority (partially recognized)|8|4|17|-20.0
LBN|President Joseph Aoun|PM Nawaf Salam|Confessional parliamentary republic|30|10|28|2.0
JOR|King Abdullah II|PM Jafar Hassan|Constitutional monarchy|60|16|55|2.5
OMN|Sultan Haitham bin Tariq||Absolute monarchy|76|16|110|2.5
BHR|King Hamad bin Isa Al Khalifa|PM Crown Prince Salman|Constitutional monarchy|64|10|47|3.0
BLR|President Alexander Lukashenko|PM Alexander Turchin|Presidential republic (authoritarian)|52|18|75|2.0
SRB|President Aleksandar Vučić|PM Đuro Macut|Parliamentary republic|46|18|90|3.0
GEO|President Mikheil Kavelashvili|PM Irakli Kobakhidze|Parliamentary republic|40|10|35|6.5
ARM|President Vahagn Khachaturyan|PM Nikol Pashinyan|Parliamentary republic|52|12|26|5.0
AZE|President Ilham Aliyev|PM Ali Asadov|Presidential republic (authoritarian)|62|20|75|2.5
SVK|President Peter Pellegrini|PM Robert Fico|Parliamentary republic|54|14|140|1.5
BGR|President Rumen Radev|PM Rosen Zhelyazkov|Parliamentary republic|50|14|110|2.5
HRV|President Zoran Milanović|PM Andrej Plenković|Parliamentary republic|66|14|95|3.0
SVN|President Nataša Pirc Musar|PM Robert Golob|Parliamentary republic|72|8|75|1.5
LTU|President Gitanas Nausėda|PM Inga Ruginienė|Semi-presidential republic|70|12|85|2.5
LVA|President Edgars Rinkēvičs|PM Evika Siliņa|Parliamentary republic|68|10|45|1.5
EST|President Alar Karis|PM Kristen Michal|Parliamentary republic|72|10|43|1.0
LUX|Grand Duke Guillaume|PM Luc Frieden|Constitutional monarchy|88|4|95|1.5
ISL|President Halla Tómasdóttir|PM Kristrún Frostadóttir|Parliamentary republic|86|1|33|1.5
CYP|President Nikos Christodoulides||Presidential republic|70|8|36|3.0
MLT|President Myriam Spiteri Debono|PM Robert Abela|Parliamentary republic|76|3|25|4.0
ALB|President Bajram Begaj|PM Edi Rama|Parliamentary republic|58|8|28|3.5
MKD|President Gordana Siljanovska-Davkova|PM Hristijan Mickoski|Parliamentary republic|54|6|17|3.0
MNE|President Jakov Milatović|PM Milojko Spajić|Parliamentary republic|58|4|9|3.0
BIH|Tripartite Presidency|Chair Borjana Krišto|Federal parliamentary republic|38|6|30|2.5
KOS|President Vjosa Osmani|PM Albin Kurti (caretaker)|Parliamentary republic (partially recognized)|50|4|12|4.0
MDA|President Maia Sandu|PM Alexandru Munteanu|Parliamentary republic|50|4|20|2.0
CYN|President Tufan Erhürman|PM Ünal Üstel|Parliamentary republic (recognized only by Turkey)|58|4|5|2.0
TKM|President Serdar Berdimuhamedow|Chairman Gurbanguly Berdimuhamedow|One-party authoritarian republic|56|10|80|5.0
KGZ|President Sadyr Japarov|Chairman Adylbek Kasymaliev|Presidential republic (authoritarian)|54|8|19|8.0
TJK|President Emomali Rahmon|PM Kokhir Rasulzoda|Presidential republic (authoritarian)|52|7|14|8.0
MNG|President Ukhnaagiin Khürelsükh|PM Gombojavyn Zandanshatar|Semi-presidential republic|56|6|23|5.5
NPL|President Ram Chandra Poudel|PM Sushila Karki (interim)|Federal parliamentary republic (interim gov.)|32|8|44|4.0
LKA|President Anura Kumara Dissanayake|PM Harini Amarasuriya|Semi-presidential republic|50|10|95|4.0
BTN|King Jigme Khesar Namgyel Wangchuck|PM Tshering Tobgay|Constitutional monarchy|80|1|3|5.0
MDV|President Mohamed Muizzu||Presidential republic|56|1|7|5.0
KHM|King Norodom Sihamoni|PM Hun Manet|Constitutional monarchy (dominant party)|56|12|50|5.5
LAO|President Thongloun Sisoulith|PM Sonexay Siphandone|One-party socialist state (LPRP)|52|6|16|4.0
BRN|Sultan Hassanal Bolkiah||Absolute monarchy|82|5|15|2.0
TLS|President José Ramos-Horta|PM Xanana Gusmão|Semi-presidential republic|60|1|2.2|3.5
PNG|King Charles III|PM James Marape|Parliamentary constitutional monarchy|38|3|33|4.5
FJI|President Ratu Naiqama Lalabalavu|PM Sitiveni Rabuka|Parliamentary republic|60|2|6|3.0
KEN|President William Ruto||Presidential republic|42|16|130|5.0
TZA|President Samia Suluhu Hassan|PM Mwigulu Nchemba|Presidential republic (dominant party)|46|12|85|6.0
UGA|President Yoweri Museveni|PM Robinah Nabbanja|Presidential republic (authoritarian)|46|12|60|6.0
RWA|President Paul Kagame|PM Justin Nsengiyumva|Presidential republic (authoritarian)|62|10|15|7.0
COD|President Félix Tshisekedi|PM Judith Suminwa|Semi-presidential republic (conflict in east)|22|12|75|5.0
AGO|President João Lourenço||Presidential republic|46|14|110|2.5
MOZ|President Daniel Chapo|PM Maria Benvinda Levi|Presidential republic|32|6|24|2.5
ZWE|President Emmerson Mnangagwa||Presidential republic (authoritarian)|36|8|40|4.0
ZMB|President Hakainde Hichilema||Presidential republic|56|5|28|5.0
GHA|President John Mahama||Presidential republic|58|7|85|4.5
CIV|President Alassane Ouattara|PM Robert Beugré Mambé|Presidential republic|56|7|90|6.0
SEN|President Bassirou Diomaye Faye|PM Ousmane Sonko|Presidential republic|56|6|35|8.0
CMR|President Paul Biya|PM Joseph Ngute|Presidential republic (authoritarian)|34|8|55|3.5
TCD|President Mahamat Déby|PM Allamaye Halina|Presidential republic (military-backed)|26|9|20|3.5
TUN|President Kais Saied|PM Sara Zaafrani Zenzri|Presidential republic (authoritarian)|46|8|55|1.8
GAB|President Brice Oligui Nguema||Presidential republic|46|4|21|2.5
GIN|President Mamady Doumbouya|PM Amadou Oury Bah|Military-led transitional government|36|5|25|6.0
ERI|President Isaias Afwerki||One-party state|40|8|3|3.0
DJI|President Ismaïl Omar Guelleh|PM Abdoulkader Kamil Mohamed|Presidential republic|52|3|4.5|6.0
SOL|President Abdirahman Irro||Presidential republic (unrecognized)|52|3|8|3.0
CAF|President Faustin-Archange Touadéra|PM Félix Moloua|Presidential republic (conflict)|20|3|3|1.5
ECU|President Daniel Noboa||Presidential republic|40|12|125|2.0
BOL|President Rodrigo Paz||Presidential republic|40|8|50|1.0
PRY|President Santiago Peña||Presidential republic|58|6|45|4.0
URY|President Yamandú Orsi||Presidential republic|76|6|82|2.0
NIC|Co-Presidents Daniel Ortega & Rosario Murillo||Presidential republic (authoritarian)|40|4|19|3.5
SLV|President Nayib Bukele||Presidential republic|66|5|36|2.5
GTM|President Bernardo Arévalo||Presidential republic|48|5|115|3.5
HND|President Xiomara Castro||Presidential republic|40|4|38|3.5
PAN|President José Raúl Mulino||Presidential republic|56|3|88|4.0
CRI|President Rodrigo Chaves||Presidential republic|70|1|95|4.0
DOM|President Luis Abinader||Presidential republic|64|6|130|4.5
JAM|King Charles III|PM Andrew Holness|Parliamentary constitutional monarchy|58|2|20|1.5
GUY|President Irfaan Ali|PM Mark Phillips|Parliamentary republic|58|2|25|10.0
SUR|President Jennifer Geerlings-Simons||Parliamentary republic|50|1|4.5|3.0
VAT|Pope Leo XIV|Cardinal Pietro Parolin (Secretary of State)|Elective absolute theocratic monarchy|92|1|0.4|0.0
VUT|President Nikenike Vurobaravu|PM Jotham Napat|Parliamentary republic|55|1|1.2|2.5
FSM|President Wesley Simina||Federal republic (Compact of Free Association with the US)|75|1|0.5|2.0
MHL|President Hilda Heine||Presidential republic (Compact of Free Association with the US)|72|1|0.3|2.0
TTO|President Christine Kangaloo|PM Kamla Persad-Bissessar|Parliamentary republic|52|4|29|1.5
TON|King Tupou VI|PM Lord Fakafanua|Constitutional monarchy|75|1|0.5|2.5
TGO|President Jean-Lucien Savi de Tové|President of the Council Faure Gnassingbé|Parliamentary republic (dominant-party)|52|5|9.5|5.0
SWZ|King Mswati III|PM Russell Dlamini|Absolute monarchy|52|3|5|3.0
SLB|King Charles III|PM Jeremiah Manele|Constitutional monarchy, parliamentary|55|1|1.7|2.5
SLE|President Julius Maada Bio||Presidential republic|52|3|6.5|4.5
SYC|President Patrick Herminie||Presidential republic|78|2|2.2|3.0
STP|President Carlos Vila Nova||Semi-presidential republic|58|1|0.7|3.0
SMR|Captains Regent (rotating)||Parliamentary diarchic republic|90|1|2.1|1.5
WSM|Head of State Tuimalealiifano Vaaletoa Sualauvi II|PM La'auli Leuatea Schmidt|Parliamentary republic|75|1|0.9|3.0
VCT|King Charles III|PM Godwin Friday|Constitutional monarchy, parliamentary|68|1|1|3.0
LCA|King Charles III|PM Philip J. Pierre|Constitutional monarchy, parliamentary|70|1|2.8|3.0
KNA|King Charles III|PM Terrance Drew|Constitutional monarchy, parliamentary|72|1|1.1|3.0
PLW|President Surangel Whipps Jr.||Presidential republic (Compact of Free Association with the US)|78|1|0.3|3.0
NRU|President David Adeang||Parliamentary republic|60|1|0.15|2.0
NAM|President Netumbo Nandi-Ndaitwah||Semi-presidential republic|68|4|13|3.5
MCO|Prince Albert II|Minister of State Christophe Mirmand|Constitutional monarchy (principality)|92|2|8.6|2.0
MUS|President Dharam Gokhool|PM Navin Ramgoolam|Parliamentary republic|70|2|15.5|3.5
MRT|President Mohamed Ould Ghazouani|PM Mokhtar Ould Djay|Semi-presidential republic|55|8|11|4.5
MWI|President Peter Mutharika||Presidential republic|48|3|13|3.5
MDG|Col. Michael Randrianirina (military-led transition)|PM Herintsalama Rajaonarivelo|Military transitional government|35|5|17|3.0
LIE|Prince Hans-Adam II (Hereditary Prince Alois as regent)|PM Brigitte Haas|Constitutional monarchy (principality)|92|1|7.5|1.5
LBR|President Joseph Boakai||Presidential republic|52|2|4.5|5.0
LSO|King Letsie III|PM Sam Matekane|Constitutional monarchy, parliamentary|50|2|2.2|2.5
KIR|President Taneti Maamau||Presidential republic|65|1|0.3|3.5
GNB|Gen. Horta N'Tam (military transition)||Military transitional government|30|3|2|4.0
GRD|King Charles III|PM Dickon Mitchell|Constitutional monarchy, parliamentary|75|1|1.4|3.5
GMB|President Adama Barrow||Presidential republic|52|2|2.3|5.5
GNQ|President Teodoro Obiang Nguema Mbasogo|PM Manuela Roka Botey|Presidential republic (authoritarian)|50|5|12|1.0
DMA|President Sylvanie Burton|PM Roosevelt Skerrit|Parliamentary republic|72|1|0.6|4.0
COG|President Denis Sassou Nguesso||Presidential republic (authoritarian)|50|4|14|3.0
COM|President Azali Assoumani||Presidential republic|52|2|1.4|3.5
CPV|President José Maria Neves|PM Ulisses Correia e Silva|Semi-presidential republic|80|2|2.4|4.5
BDI|President Évariste Ndayishimiye||Presidential republic|40|4|2.6|3.5
BWA|President Duma Boko||Parliamentary republic|70|4|19|2.5
BEN|President Patrice Talon||Presidential republic|58|4|20|6.0
BLZ|King Charles III|PM Johnny Briceño|Constitutional monarchy, parliamentary|65|2|3.2|3.0
BRB|President Jeffrey Bostic|PM Mia Mottley|Parliamentary republic|80|2|6.5|3.0
BHS|King Charles III|PM Philip Davis|Constitutional monarchy, parliamentary|72|3|14|2.5
ATG|King Charles III|PM Gaston Browne|Constitutional monarchy, parliamentary|72|1|2.3|3.5
AND|Co-Princes Emmanuel Macron and Joan-Enric Vives|Head of Government Xavier Espot Zamora|Parliamentary co-principality|92|1|3.9|2.0
TUV|King Charles III|PM Feleti Teo|Constitutional monarchy, parliamentary|70|1|0.06|3.0
`;

  const BASE = {};
  TABLE.trim().split('\n').forEach((line) => {
    const [code, hos, hog, gov, stab, mil, gdp, growth] = line.split('|');
    BASE[code] = { hos, hog: hog || '', gov, stab: +stab, mil: +mil, gdp: +gdp, growth: +growth };
  });

  // Blocs — membership by Natural Earth ADM0_A3 code. Order = map priority in the Sovereignty overlay.
  const BLOCS = [
    { id: 'EU', name: 'European Union', short: 'EU', type: 'Political & economic union', color: '#3d7bff',
      members: 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE' },
    { id: 'NATO', name: 'North Atlantic Treaty Organization', short: 'NATO', type: 'Military alliance', color: '#1f4fb8',
      members: 'USA CAN GBR FRA DEU ITA ESP PRT NLD BEL LUX DNK NOR ISL TUR GRC POL CZE SVK HUN ROU BGR EST LVA LTU SVN HRV ALB MNE MKD FIN SWE' },
    { id: 'CSTO', name: 'Collective Security Treaty Organization', short: 'CSTO', type: 'Military alliance', color: '#c43c3c',
      members: 'RUS BLR KAZ KGZ TJK ARM' },
    { id: 'EAEU', name: 'Eurasian Economic Union', short: 'EAEU', type: 'Economic union', color: '#a33a3a',
      members: 'RUS BLR KAZ KGZ ARM' },
    { id: 'GCC', name: 'Gulf Cooperation Council', short: 'GCC', type: 'Regional political & economic union', color: '#1fa37a',
      members: 'SAU ARE QAT KWT BHR OMN' },
    { id: 'ASEAN', name: 'Association of Southeast Asian Nations', short: 'ASEAN', type: 'Regional organization', color: '#8d5cf6',
      members: 'BRN KHM IDN LAO MYS MMR PHL SGP THA VNM TLS' },
    { id: 'AES', name: 'Alliance of Sahel States', short: 'AES', type: 'Confederation (military juntas)', color: '#d4692a',
      members: 'MLI BFA NER' },
    { id: 'USMCA', name: 'US–Mexico–Canada Agreement', short: 'USMCA', type: 'Free trade area', color: '#5a7bb0',
      members: 'USA MEX CAN' },
    { id: 'MERCOSUR', name: 'Southern Common Market', short: 'Mercosur', type: 'Customs union', color: '#d24f8c',
      members: 'ARG BRA PRY URY BOL' },
    { id: 'SCO', name: 'Shanghai Cooperation Organisation', short: 'SCO', type: 'Security & political organization', color: '#e0a526',
      members: 'CHN RUS IND PAK KAZ KGZ TJK UZB IRN BLR' },
    { id: 'BRICS', name: 'BRICS', short: 'BRICS', type: 'Economic partnership', color: '#e3b341',
      members: 'BRA RUS IND CHN ZAF EGY ETH IRN ARE IDN' },
    { id: 'ECOWAS', name: 'Economic Community of West African States', short: 'ECOWAS', type: 'Regional economic community', color: '#9b7a3c',
      members: 'BEN CPV CIV GMB GHA GIN GNB LBR NGA SEN SLE TGO' },
    { id: 'AU', name: 'African Union', short: 'AU', type: 'Continental union', color: '#8a6d3b',
      members: 'DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COG COD CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GIN GNB KEN LSO LBR LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA STP SEN SYC SLE SOM ZAF SDS SDN TZA TGO TUN UGA ZMB ZWE SAH' },
    { id: 'ARAB', name: 'Arab League', short: 'Arab League', type: 'Regional organization', color: '#3f8f5a',
      members: 'DZA BHR COM DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSX QAT SAU SOM SDN SYR TUN ARE YEM' },
    { id: 'OIC', name: 'Organisation of Islamic Cooperation', short: 'OIC', type: 'Intergovernmental organization', color: '#2f6f4f',
      members: 'AFG ALB DZA AZE BHR BGD BEN BRN BFA CMR TCD COM CIV DJI EGY GAB GMB GIN GNB GUY IDN IRN IRQ JOR KAZ KWT KGZ LBN LBY MYS MDV MLI MRT MAR MOZ NER NGA OMN PAK PSX QAT SAU SEN SLE SOM SDN SUR SYR TJK TGO TUN TUR TKM UGA ARE UZB YEM' },
    { id: 'QUAD', name: 'Quadrilateral Security Dialogue', short: 'Quad', type: 'Strategic dialogue', color: '#2aa3c4', members: 'USA JPN IND AUS' },
    { id: 'AUKUS', name: 'AUKUS', short: 'AUKUS', type: 'Security pact', color: '#2b6cb0', members: 'AUS GBR USA' },
    { id: 'G7', name: 'Group of Seven', short: 'G7', type: 'Economic forum', color: '#6b8cc9', members: 'USA JPN DEU GBR FRA ITA CAN' },
  ].map((b) => ({ ...b, members: b.members.split(' '), custom: false, founded: 'pre-2026' }));

  // Blocs that do not decide map colour (forums/dialogues) — they still show in the dossier.
  const NON_TERRITORIAL = ['QUAD', 'AUKUS', 'G7', 'OIC', 'ARAB', 'SCO', 'BRICS', 'USMCA', 'AU', 'EAEU'];
  // Aligned non-members: drawn in a soft "sphere" colour on the Sovereignty overlay.
  const SPHERES = {
    'US-aligned': { color: '#2e8fb8', members: 'JPN KOR AUS NZL TWN ISR PHL UKR MDA' },
    'Russia-aligned': { color: '#8f2f2f', members: 'SYR_ PRK_ NIC_ VEN_' },
    'China-aligned': { color: '#b8462b', members: 'CHN PRK LAO KHM_ PAK_ MMR_' },
    'BRICS / Global South': { color: '#7f9a3a', members: 'BRA IND ZAF EGY ETH IRN IDN_' },
  };
  Object.values(SPHERES).forEach((s) => { s.members = s.members.split(' ').filter((c) => !c.endsWith('_')); });

  // Pre-set bilateral hostility/affinity (symmetric). Positive = warm, negative = hostile.
  const PAIRS = `
USA RUS -55|USA CHN -40|USA IRN -85|USA PRK -85|USA VEN -75|USA CUB -60|USA ISR 75|USA GBR 70|USA JPN 70|USA KOR 60|USA CAN 30|USA MEX 15|USA TWN 55|USA SAU 45|USA ARE 45|USA IND 25|USA PHL 50|USA AUS 65|USA UKR 35|USA BRA -5|USA ZAF -25|USA NIC -50|USA COL -15|USA DNK 0|USA ARG 55|USA SLV 50|USA POL 55|USA DEU 35|USA FRA 30|USA QAT 35
RUS UKR -100|RUS POL -60|RUS EST -60|RUS LVA -60|RUS LTU -60|RUS FIN -55|RUS GBR -60|RUS BLR 85|RUS CHN 60|RUS IRN 55|RUS PRK 65|RUS IND 35|RUS HUN 15|RUS SRB 40|RUS GEO -25|RUS SYR -10|RUS VEN 40|RUS CUB 45|RUS MLI 50|RUS BFA 50|RUS NER 45|RUS KAZ 35|RUS DEU -45|RUS FRA -45|RUS SWE -50|RUS DNK -45|RUS NOR -40|RUS CZE -40|RUS ROU -45|RUS MDA -40|RUS AZE -15|RUS ARM -5
CHN TWN -70|CHN JPN -35|CHN IND -20|CHN PHL -45|CHN VNM -10|CHN PAK 70|CHN PRK 50|CHN KHM 55|CHN LAO 50|CHN AUS -15|CHN KOR -5|CHN IRN 40|CHN MMR 30|CHN BRA 30|CHN ZAF 30|CHN SRB 40|CHN LTU -35
IND PAK -75|IND BGD -15|IND AFG 5|IND NPL 10|IND LKA 15|IND ISR 35|IND JPN 40|IND ARE 40|IND FRA 40|IND MDV -10|IND BTN 60|IND TUR -20|IND AZE -20
ISR IRN -95|ISR PSX -90|ISR LBN -60|ISR SYR -30|ISR TUR -55|ISR EGY 10|ISR JOR 5|ISR ARE 20|ISR BHR 15|ISR MAR 15|ISR SAU -10|ISR YEM -70|ISR QAT -25|ISR IRQ -40|ISR ZAF -45
IRN SAU -25|IRN ARE -15|IRN IRQ 30|IRN AZE -15|IRN YEM 20|IRN AFG -10|IRN GBR -50|IRN FRA -40|IRN DEU -40|IRN SYR -40
KOR PRK -70|JPN PRK -70|KOR JPN 20|ARM AZE -35|GRC TUR -15|CYP TUR -50|CYP CYN -50|TUR CYN 85|MAR DZA -55|SAU YEM -35|ARE YEM -20|EGY ETH -45|ETH ERI -55|SDN ARE -30|SDN EGY 30|PAK AFG -45|COD RWA -65|SRB KOS -70|KOS ALB 70|GRC MKD 0|VEN GUY -45|CHL BOL -15|SOM SOL -60|ETH SOL 30|THA KHM -45|AZE TUR 80|PAK TUR 55|PAK SAU 50|UKR POL 40|UKR GBR 60|UKR DEU 45|UKR FRA 45|UKR HUN -30|UKR BLR -70|BLR POL -50|BLR LTU -50|CHN USA -40|MLI DZA -40|NER FRA -50|MLI FRA -55|BFA FRA -50|MLI CIV -15|COL VEN -15|ARG GBR -20|ARG BRA 10|PER BOL 0|ECU COL 10|KAZ CHN 20
`;
  const RELPAIRS = {};
  PAIRS.trim().split(/[\n|]/).forEach((s) => {
    const [a, b, v] = s.trim().split(/\s+/);
    if (!a) return;
    RELPAIRS[a + '-' + b] = +v; RELPAIRS[b + '-' + a] = +v;
  });

  // Ongoing tensions at scenario start
  const TENSIONS = [
    { title: 'Russia–Ukraine War', parties: ['RUS', 'UKR'], severity: 95, desc: 'Full-scale war enters its fifth year; ceasefire diplomacy stalled, European rearmament accelerating.' },
    { title: 'Gaza aftermath & West Bank', parties: ['ISR', 'PSX'], severity: 80, desc: 'Fragile ceasefire, humanitarian crisis, disputed reconstruction and governance plans.' },
    { title: 'Taiwan Strait pressure', parties: ['CHN', 'TWN', 'USA'], severity: 70, desc: 'PLA exercises around Taiwan; US arms sales and semiconductor leverage.' },
    { title: 'Iran nuclear standoff', parties: ['IRN', 'ISR', 'USA'], severity: 75, desc: 'After 2025 strikes, snapback sanctions and enrichment uncertainty keep the Gulf on edge.' },
    { title: 'Sudan civil war', parties: ['SDN'], severity: 85, desc: 'SAF vs RSF; worst humanitarian crisis on Earth, famine across Darfur and Kordofan.' },
    { title: 'US–China trade & tech war', parties: ['USA', 'CHN'], severity: 60, desc: 'Tariff truces, rare-earth export controls and chip restrictions oscillate.' },
    { title: 'US pressure on Venezuela', parties: ['USA', 'VEN'], severity: 70, desc: 'US naval build-up in the Caribbean and strikes on alleged narco-vessels.' },
    { title: 'India–Pakistan rivalry', parties: ['IND', 'PAK'], severity: 60, desc: 'Tense after the May 2025 clashes; Indus Waters Treaty suspended.' },
    { title: 'Korean Peninsula', parties: ['PRK', 'KOR', 'USA'], severity: 50, desc: 'DPRK missile programme and deepening Pyongyang–Moscow military ties.' },
    { title: 'Eastern DR Congo conflict', parties: ['COD', 'RWA'], severity: 65, desc: 'M23 holds Goma and Bukavu despite US- and Qatar-brokered peace frameworks.' },
    { title: 'Sahel insurgency', parties: ['MLI', 'BFA', 'NER'], severity: 70, desc: 'Jihadist blockades; AES juntas pivot to Russia after expelling Western forces.' },
    { title: 'South China Sea disputes', parties: ['CHN', 'PHL', 'VNM'], severity: 55, desc: 'Coast guard confrontations at Scarborough Shoal and the Spratlys.' },
    { title: 'Myanmar civil war', parties: ['MMR'], severity: 70, desc: 'Junta stages elections while resistance forces hold much of the periphery.' },
    { title: 'Yemen & Red Sea', parties: ['YEM', 'ISR', 'SAU'], severity: 55, desc: 'Houthi attacks on shipping and Israel; Suez traffic still depressed.' },
    { title: 'Arctic & Greenland', parties: ['USA', 'DNK'], severity: 35, desc: 'US interest in Greenland strains transatlantic ties; Arctic militarisation.' },
    { title: 'Haiti gang crisis', parties: ['HTI'], severity: 60, desc: 'Gangs control most of Port-au-Prince; new Gang Suppression Force authorized.' },
  ];

  const TITLES = ['President', 'Prime Minister', 'Chancellor', 'Supreme Leader', 'King', 'Queen', 'Emir', 'Sultan',
    'Premier', 'Chairman', 'General Secretary', 'First Minister', 'Lord Protector', 'Consul', 'Chief Executive'];
  const VISIONS = [
    { name: 'Regional Integrator', text: 'Build a prosperous regional union through trade, infrastructure and shared institutions.' },
    { name: 'Great Power Restoration', text: 'Restore national greatness through military modernization and decisive foreign policy.' },
    { name: 'Neutral Broker', text: 'Stay non-aligned, mediate conflicts and profit from every bloc.' },
    { name: 'Economic Miracle', text: 'Deregulate, attract investment and achieve rapid growth above all.' },
    { name: 'Green Transition', text: 'Lead the world in clean energy, climate diplomacy and technological sovereignty.' },
    { name: 'Democratic Renewal', text: 'Strengthen institutions, fight corruption and champion liberal democracy abroad.' },
    { name: 'Revolutionary Vanguard', text: 'Challenge the existing order and export our ideology to sympathetic movements.' },
  ];

  const ORDER_CATEGORIES = [
    { id: 'diplomacy', name: 'Diplomacy & Treaties', short: 'DIP' },
    { id: 'economy', name: 'Economic & Infrastructure', short: 'ECO' },
    { id: 'military', name: 'Military & Defense', short: 'MIL' },
    { id: 'intel', name: 'Intelligence & Covert Ops', short: 'INT' },
    { id: 'domestic', name: 'Domestic Reform', short: 'DOM' },
  ];
  const TEMPLATES = [
    { cat: 'diplomacy', label: 'Propose Trade & Defense Union', text: 'Propose a comprehensive trade and mutual-defense union with {target}, including a customs union, joint command structure and a path toward political integration.' },
    { cat: 'diplomacy', label: 'Launch Diplomatic Summit', text: 'Host a high-level diplomatic summit in our capital with {target} and regional partners to de-escalate tensions and sign a cooperation framework.' },
    { cat: 'diplomacy', label: 'Seek Bloc Membership', text: 'Formally apply to join {bloc}, launching accession talks and lobbying existing members.' },
    { cat: 'diplomacy', label: 'Unification Referendum', text: 'Propose a voluntary unification referendum with {target} to form a federal union under a shared constitution.' },
    { cat: 'economy', label: 'Fund Regional Infrastructure', text: 'Launch a $25bn regional infrastructure fund (rail, ports, energy grids) connecting us with {target} and neighbouring states.' },
    { cat: 'economy', label: 'Sign Free Trade Agreement', text: 'Negotiate a free trade agreement with {target}, cutting tariffs on 90% of goods over five years.' },
    { cat: 'economy', label: 'Impose Sanctions', text: 'Impose targeted economic sanctions on {target}: asset freezes on elites, export controls on dual-use technology.' },
    { cat: 'military', label: 'Modernize Armed Forces', text: 'Raise defense spending by 0.5% of GDP to modernize air defense, drones and naval capabilities.' },
    { cat: 'military', label: 'Joint Military Exercises', text: 'Conduct large-scale joint military exercises with {target} near contested borders to signal deterrence.' },
    { cat: 'intel', label: 'Covert Influence Campaign', text: 'Run a covert intelligence operation inside {target} to cultivate sympathetic political factions and gather strategic intelligence.' },
    { cat: 'intel', label: 'Counter-Intelligence Sweep', text: 'Order a nationwide counter-intelligence sweep against foreign espionage and disinformation networks.' },
    { cat: 'domestic', label: 'Anti-Corruption Drive', text: 'Launch a sweeping anti-corruption drive with an independent prosecutor and asset-disclosure laws for officials.' },
    { cat: 'domestic', label: 'Social Investment Package', text: 'Pass a social investment package expanding healthcare, housing and youth employment programs.' },
  ];

  const FACTIONS = [
    { id: 'sec', name: 'Security & Military Brass', short: 'Security', agenda: 'Defense budget, borders, deterrence', color: '#d9766f' },
    { id: 'biz', name: 'Business & Financial Elites', short: 'Business', agenda: 'GDP growth, trade routes, low sanctions', color: '#d4a94e' },
    { id: 'cul', name: 'Traditional & Cultural Base', short: 'Traditional', agenda: 'National sovereignty, identity, social stability', color: '#b79fd4' },
    { id: 'urb', name: 'Urban & Reformist Public', short: 'Urban', agenda: 'Living standards, anti-corruption, civil stability', color: '#7cc4e8' },
  ];
  const FACTION_NATIONS = ['USA', 'CHN', 'RUS', 'IND', 'GBR', 'FRA', 'DEU', 'JPN', 'TUR', 'SAU', 'IRN', 'BRA', 'ISR', 'PAK'];

  // holders = states that control the shoreline; patrons = outside powers with strong naval influence; share = approx % of world trade
  const CHOKEPOINTS = [
    { id: 'hormuz', short: 'Hormuz', name: 'Strait of Hormuz', lat: 26.55, lng: 56.4, holders: ['IRN', 'OMN', 'ARE'], patrons: ['USA'], share: 21, between: 'Persian Gulf ↔ Gulf of Oman', note: 'Roughly a fifth of the world\'s oil passes here.', start: 'contested' },
    { id: 'babel', short: 'Bab-el-Mandeb', name: 'Bab-el-Mandeb', lat: 12.6, lng: 43.35, holders: ['YEM', 'DJI', 'ERI'], patrons: ['USA'], share: 12, between: 'Red Sea ↔ Gulf of Aden', note: 'Gateway to the Red Sea and Suez; shipping is harassed.', start: 'contested' },
    { id: 'suez', short: 'Suez', name: 'Suez Canal', lat: 30.45, lng: 32.35, holders: ['EGY'], patrons: [], share: 12, between: 'Red Sea ↔ Mediterranean', note: 'The shortest sea route between Asia and Europe.' },
    { id: 'bosporus', short: 'Bosporus', name: 'Turkish Straits (Bosporus)', lat: 41.12, lng: 29.07, holders: ['TUR'], patrons: [], share: 3, between: 'Black Sea ↔ Mediterranean', note: 'Controls grain, oil and Black Sea naval access under the Montreux Convention.' },
    { id: 'gibraltar', short: 'Gibraltar', name: 'Strait of Gibraltar', lat: 35.97, lng: -5.6, holders: ['ESP', 'MAR', 'GBR'], patrons: [], share: 5, between: 'Atlantic ↔ Mediterranean', note: 'The western door of the Mediterranean.' },
    { id: 'malacca', short: 'Malacca', name: 'Strait of Malacca', lat: 2.6, lng: 101.3, holders: ['MYS', 'SGP', 'IDN'], patrons: ['USA'], share: 25, between: 'Indian Ocean ↔ South China Sea', note: 'The busiest route between the Middle East and East Asia.' },
    { id: 'panama', short: 'Panama', name: 'Panama Canal', lat: 9.08, lng: -79.68, holders: ['PAN'], patrons: ['USA'], share: 5, between: 'Atlantic ↔ Pacific', note: 'Shortcut for US east-coast and Asian trade.' },
  ];

  Object.assign(S26, { CHOKEPOINTS, FACTIONS, FACTION_NATIONS, BASE, BLOCS, NON_TERRITORIAL, SPHERES, RELPAIRS, TENSIONS, TITLES, VISIONS, ORDER_CATEGORIES, TEMPLATES });
})();
