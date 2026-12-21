// Other S.H.Figuarts lines (from Tamashii Web product pages, current to December 2026, no reissues).
// Format: id|name|YYYY-MM|type(R/W/E/S)|series. Ids are permanent: saved collections point at them.
export const OTHER=`csm1|Chainsaw Man|2022-12|R|CSM
csm2|Power|2023-06|R|CSM
csm3|Samurai Sword|2023-07|R|CSM
csm4|Denji|2024-02|R|CSM
csm5|Makima|2024-06|R|CSM
csm6|Chainsaw Man [Best Selection]|2024-07|S|CSM
csm7|Aki Hayakawa|2025-03|R|CSM
csm8|Chainsaw Man (Reze Arc)|2025-10|R|CSM
csm9|Reze|2026-04|W|CSM
csm10|Bomb|2026-05|W|CSM
jjk1|Yuji Itadori|2021-03|R|JJK
jjk2|Satoru Gojo|2021-07|R|JJK
jjk3|Megumi Fushiguro|2022-01|R|JJK
jjk4|Nobara Kugisaki|2022-03|R|JJK
jjk5|Satoru Gojo (Jujutsu Kaisen 0)|2022-09|R|JJK
jjk6|Yuta Okkotsu (Jujutsu Kaisen 0)|2022-10|R|JJK
jjk7|Sukuna|2023-04|R|JJK
jjk8|Suguru Geto (Jujutsu Kaisen 0)|2023-05|R|JJK
jjk9|Aoi Todo|2023-12|R|JJK
jjk10|Satoru Gojo (Jujutsu Technical High School)|2024-01|R|JJK
jjk11|Suguru Geto (Jujutsu Technical High School)|2024-02|R|JJK
jjk12|Yuji Itadori [Best Selection]|2024-11|S|JJK
jjk13|Toji Fushiguro|2026-01|R|JJK
jjk14|Yuji Itadori (Sukuna's Vessel)|2026-03|R|JJK
jjk15|Yuta Okkotsu (Special Grade Jujutsu Sorcerer)|2026-05|R|JJK
jjk16|Yuji Itadori (120% of Potential)|2026-11|R|JJK
jjk17|Choso|2027-01|R|JJK
jjk18|Mahito|2027-04|R|JJK
jjk19|Kento Nanami|2027-05|R|JJK
mha1|Izuku Midoriya|2024-12|R|MHA
mha2|Katsuki Bakugo|2025-03|R|MHA
mha3|Izuku Midoriya & Katsuki Bakugo Plus Ultra Option Parts Set|2025-03|R|MHA
mha4|Shoto Todoroki|2025-06|R|MHA
mha5|Ochaco Uraraka|2025-10|R|MHA
mha6|Tomura Shigaraki|2026-04|R|MHA
mha7|Katsuki Bakugo (The Beginning)|2026-05|W|MHA
mha8|Koichi Haimawari|2026-09|R|MHA
mha9|All Might|2026-10|R|MHA
mha10|Dark Deku|2027-01|W|MHA
mha11|Izuku Midoriya (Gearshift)|2027-03|S|MHA
mha12|One For All Plus Ultra Option Parts Set|2027-03|R|MHA
mha13|Endeavor|2027-04|R|MHA
mha14|All For One (Final Battle Set)|2027-04|W|MHA
mha15|Izuku Midoriya & Katsuki Bakugo (Childhood Set)|2027-05|W|MHA
mha16|Katsuki Bakugo (Plus Ultra)|2027-06|W|MHA
ds1|Tanjiro Kamado|2024-07|R|DS
ds2|Nezuko Kamado|2024-08|R|DS
ds3|Giyu Tomioka|2024-09|R|DS
ds4|Kyojuro Rengoku|2025-06|R|DS
ds5|Akaza|2025-07|R|DS
ds6|Zenitsu Agatsuma|2025-08|R|DS
ds7|Shinobu Kocho|2025-09|R|DS
ds8|Tanjiro Kamado (The Final Battle in the Infinity Castle)|2026-06|R|DS
ds9|Inosuke Hashibira|2026-09|R|DS
ds10|Tanjiro Kamado & Giyu Tomioka Water Breathing Effect Set|2026-10|R|DS
ds11|Doma|2026-11|R|DS
ds12|Tanjiro Kamado (Store Limited Edition)|2026-12|S|DS
ds13|Tengen Uzui|2027-04|R|DS
ds14|Muichiro Tokito|2027-05|R|DS
ds15|Mitsuri Kanroji|2027-06|R|DS`;

// Character groups per line: [label, name test, search term]
export const CHL_OTHER={csm:[
  ['Chainsaw Man & Denji',n=>/chainsaw man|denji/i.test(n),'Chainsaw'],
  ['Power',n=>/^power/i.test(n)],
  ['Makima',n=>/makima/i.test(n)],
  ['Aki Hayakawa',n=>/aki hayakawa/i.test(n),'Aki'],
  ['Reze & Bomb',n=>/reze|bomb/i.test(n),'Reze'],
  ['Samurai Sword',n=>/samurai sword/i.test(n),'Samurai']
],jjk:[
  ['Yuji Itadori',n=>/itadori/i.test(n),'Itadori'],
  ['Satoru Gojo',n=>/gojo/i.test(n),'Gojo'],
  ['Megumi & Toji Fushiguro',n=>/fushiguro/i.test(n),'Fushiguro'],
  ['Nobara Kugisaki',n=>/kugisaki/i.test(n),'Nobara'],
  ['Yuta Okkotsu',n=>/okkotsu/i.test(n),'Yuta'],
  ['Suguru Geto',n=>/geto/i.test(n),'Geto'],
  ['Sukuna & Choso',n=>/sukuna\b(?!'s)|^choso/i.test(n)&&!/vessel/i.test(n),'Sukuna'],
  ['Aoi Todo',n=>/todo\b/i.test(n)&&!/todoroki/i.test(n),'Todo']
],mha:[
  ['Izuku Midoriya',n=>/midoriya|deku/i.test(n),'Midoriya'],
  ['Katsuki Bakugo',n=>/bakugo/i.test(n),'Bakugo'],
  ['All Might',n=>/all might|one for all/i.test(n),'All Might'],
  ['Shoto Todoroki & Endeavor',n=>/todoroki|endeavor/i.test(n),'Todoroki'],
  ['Ochaco Uraraka',n=>/uraraka/i.test(n),'Uraraka'],
  ['Villains',n=>/shigaraki|all for one/i.test(n),'Shigaraki']
],ds:[
  ['Tanjiro Kamado',n=>/tanjiro/i.test(n),'Tanjiro'],
  ['Nezuko Kamado',n=>/nezuko/i.test(n),'Nezuko'],
  ['Zenitsu & Inosuke',n=>/zenitsu|inosuke/i.test(n),'Zenitsu'],
  ['Hashira',n=>/giyu|rengoku|shinobu|tengen|muichiro|mitsuri/i.test(n),'Giyu'],
  ['Upper Moons',n=>/akaza|doma/i.test(n),'Akaza']
]};
