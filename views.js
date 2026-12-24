// What the window can look out at. Every one was looked at before it went in.
'use strict';

// Live cameras run by foto-webcam.eu. They can be shown for free if the whole picture is shown, it says where it's
// from, and tapping it opens their page. [their name for it, where it is, the city its time comes from, lat, lon]
const ALPS = [
  ['malcesine', 'Lake Garda, Italy', 'Rome', 45.74, 10.8],
  ['bardolino', 'Bardolino, Italy', 'Rome', 45.54, 10.73],
  ['brunnen', 'Lake Lucerne, Switzerland', 'Zurich', 47.0, 8.6],
  ['dreizinnenblick', 'The Three Peaks, Italy', 'Rome', 46.64, 12.23],
  ['eibsee-hotel', 'The Eibsee, Germany', 'Berlin', 47.46, 10.99],
  ['eibsee-nord', 'Above the Eibsee, Germany', 'Berlin', 47.45, 10.99],
  ['gantkofel', 'Bolzano, Italy', 'Rome', 46.49, 11.21],
  ['glecksteinhuette', 'The Gleckstein hut, Switzerland', 'Zurich', 46.63, 8.1],
  ['hoherkasten', 'The Rhine Valley, Switzerland', 'Zurich', 47.28, 9.49],
  ['huebenburg', 'Eppan, Italy', 'Rome', 46.48, 11.25],
  ['kochelsee', 'The Kochelsee, Germany', 'Berlin', 47.61, 11.32],
  ['koerbersee', 'The Körbersee, Austria', 'Vienna', 47.26, 10.12],
  ['konkordiahuette', 'The Aletsch Glacier, Switzerland', 'Zurich', 46.5, 8.05],
  ['lech', 'Lech, Austria', 'Vienna', 47.22, 10.17],
  ['meran', 'Merano, Italy', 'Rome', 46.66, 11.13],
  ['st-christina', 'Santa Cristina, Italy', 'Rome', 46.56, 11.72],
  ['tegelberg', 'Füssen, Germany', 'Berlin', 47.56, 10.78],
  ['toblach', 'Toblach, Italy', 'Rome', 46.75, 12.22],
  ['trafoi', 'Trafoi, Italy', 'Rome', 46.57, 10.51],
  ['zallinger', 'The Seiser Alm, Italy', 'Rome', 46.51, 11.69],
  ['zellamsee', 'Zell am See, Austria', 'Vienna', 47.33, 12.82],
  ['zugspitze', 'The top of the Zugspitze, Germany', 'Berlin', 47.42, 10.98],
  ['heiligenblut', 'Heiligenblut, Austria', 'Vienna', 47.02, 12.88],
  ['freiwandeck', 'The Grossglockner, Austria', 'Vienna', 47.08, 12.76]
];
// Live cameras run by the US Geological Survey, which are public domain
const VOLCANOES = [
  ['V1cam', 'Kīlauea volcano, Hawaii', 'Pacific/Honolulu', 19.41, -155.29, 'https://volcanoes.usgs.gov/observatories/hvo/cams/V1cam/images/M.jpg'],
  ['K2cam', 'The edge of Kīlauea, Hawaii', 'Pacific/Honolulu', 19.42, -155.29, 'https://volcanoes.usgs.gov/observatories/hvo/cams/K2cam/images/M.jpg'],
  ['KWcam', 'Kīlauea crater, Hawaii', 'Pacific/Honolulu', 19.4, -155.28, 'https://volcanoes.usgs.gov/observatories/hvo/cams/KWcam/images/M.jpg'],
  ['MK2cam', 'Mauna Loa, Hawaii', 'Pacific/Honolulu', 19.82, -155.47, 'https://volcanoes.usgs.gov/observatories/hvo/cams/MK2cam/images/M.jpg'],
  ['ylake', 'Yellowstone, Wyoming', 'America/Denver', 44.54, -110.4, 'https://volcanoes.usgs.gov/vsc/captures/yellowstone/current_ylake.jpg']
];
// Photos from Wikimedia Commons, for places with no camera that's free to use.
// [where it is, time zone, lat, lon, when it was taken, who took it and the licence, its page there, the picture]
const PHOTOS = [
  ['Ama Dablam, Nepal', 'Asia/Kathmandu', 27.86, 86.86, 'October 2009', 'Vyacheslav Argenberg, CC BY 4.0', 'Himalayas%2C_Ama_Dablam%2C_Nepal.jpg', 'thumb/2/29/Himalayas%2C_Ama_Dablam%2C_Nepal.jpg/1280px-Himalayas%2C_Ama_Dablam%2C_Nepal.jpg'],
  ['Cappadocia, Turkey', 'Europe/Istanbul', 38.62, 34.87, 'March 2013', 'Arian Zwegers, CC BY 2.0', 'Cappadocia_balloon_trip%2C_Ortahisar_Castle_%2811893715185%29.jpg', 'thumb/5/59/Cappadocia_balloon_trip%2C_Ortahisar_Castle_%2811893715185%29.jpg/1280px-Cappadocia_balloon_trip%2C_Ortahisar_Castle_%2811893715185%29.jpg'],
  ['Crater Lake, Oregon', 'America/Los_Angeles', 42.95, -122.1, 'June 2023', 'John Manard, CC BY-SA 2.0', 'Crater_Lake_National_Park_%282023%29.jpg', 'thumb/5/51/Crater_Lake_National_Park_%282023%29.jpg/1280px-Crater_Lake_National_Park_%282023%29.jpg'],
  ['Dubrovnik, Croatia', 'Europe/Zagreb', 42.64, 18.11, 'July 2018', 'Zysko serhii, CC BY-SA 4.0', 'The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg', 'thumb/6/67/The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg/1280px-The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg'],
  ['San Francisco, California', 'America/Los_Angeles', 37.82, -122.48, 'June 2017', 'Frank Schulenburg, CC BY-SA 4.0', 'Golden_Gate_Bridge_as_seen_from_Battery_East.jpg', 'thumb/b/bf/Golden_Gate_Bridge_as_seen_from_Battery_East.jpg/1280px-Golden_Gate_Bridge_as_seen_from_Battery_East.jpg'],
  ['The Grand Canyon, Arizona', 'America/Phoenix', 36.3, -112.75, 'June 2016', 'Lennart Sikkema, CC BY 3.0', 'Canyon_River_Tree_%28165872763%29.jpeg', 'thumb/3/31/Canyon_River_Tree_%28165872763%29.jpeg/1280px-Canyon_River_Tree_%28165872763%29.jpeg'],
  ['Hallstatt, Austria', 'Europe/Vienna', 47.56, 13.65, 'June 2019', 'C.Stadler/Bwag, CC BY-SA 4.0', 'Hallstatt_-_Zentrum_.JPG', 'thumb/b/b0/Hallstatt_-_Zentrum_.JPG/1280px-Hallstatt_-_Zentrum_.JPG'],
  ['Havana, Cuba', 'America/Havana', 23.14, -82.36, 'December 2019', 'RenaatPeeters, CC BY-SA 4.0', 'DJI_0197_crp_wiki.jpg', 'thumb/1/12/DJI_0197_crp_wiki.jpg/1280px-DJI_0197_crp_wiki.jpg'],
  ['Hokkaido, Japan', 'Asia/Tokyo', 44.12, 145.08, 'August 2014', '663highland, CC BY 2.5', '140829_Ichiko_of_Shiretoko_Goko_Lakes_Hokkaido_Japan01s5.jpg', 'thumb/6/6c/140829_Ichiko_of_Shiretoko_Goko_Lakes_Hokkaido_Japan01s5.jpg/1280px-140829_Ichiko_of_Shiretoko_Goko_Lakes_Hokkaido_Japan01s5.jpg'],
  ['Hạ Long Bay, Vietnam', 'Asia/Ho_Chi_Minh', 20.9, 107.2, 'July 2019', 'Taewangkorea, CC BY-SA 4.0', 'Ha_Long_Bay_in_2019.jpg', 'thumb/7/79/Ha_Long_Bay_in_2019.jpg/1280px-Ha_Long_Bay_in_2019.jpg'],
  ['Iguazu Falls, Brazil and Argentina', 'America/Sao_Paulo', -25.69, -54.44, 'November 2005', 'Mariordo, CC BY-SA 4.0', 'Aerial_Foz_de_Igua%C3%A7u_26_Nov_2005.jpg', 'thumb/9/91/Aerial_Foz_de_Igua%C3%A7u_26_Nov_2005.jpg/1280px-Aerial_Foz_de_Igua%C3%A7u_26_Nov_2005.jpg'],
  ['Istanbul, Turkey', 'Europe/Istanbul', 41.01, 28.95, 'July 2022', 'Hunanuk, CC0', 'Historical_peninsula_and_modern_skyline_of_Istanbul.jpg', 'thumb/c/cb/Historical_peninsula_and_modern_skyline_of_Istanbul.jpg/1280px-Historical_peninsula_and_modern_skyline_of_Istanbul.jpg'],
  ['Lake Bled, Slovenia', 'Europe/Ljubljana', 46.36, 14.09, 'July 2012', 'Canadianhockey91, CC BY-SA 3.0', 'Lake_Bled_from_the_Mountain.jpg', 'thumb/8/84/Lake_Bled_from_the_Mountain.jpg/1280px-Lake_Bled_from_the_Mountain.jpg'],
  ['Lauterbrunnen, Switzerland', 'Europe/Zurich', 46.59, 7.91, 'June 2022', 'Chensiyuan, CC BY-SA 4.0', '1_lauterbrunnen_valley_wengen_2022.jpg', 'thumb/2/29/1_lauterbrunnen_valley_wengen_2022.jpg/1280px-1_lauterbrunnen_valley_wengen_2022.jpg'],
  ['The Li River, China', 'Asia/Shanghai', 24.63, 110.64, 'June 2018', 'xiquinhosilva, CC BY 2.0', '87318-Li-River.jpg', 'thumb/c/c3/87318-Li-River.jpg/1280px-87318-Li-River.jpg'],
  ['Machu Picchu, Peru', 'America/Lima', -13.16, -72.55, 'May 2023', 'Draceane, CC BY-SA 4.0', 'Machu_Picchu%2C_2023_%28012%29.jpg', 'thumb/b/bb/Machu_Picchu%2C_2023_%28012%29.jpg/1280px-Machu_Picchu%2C_2023_%28012%29.jpg'],
  ['Meteora, Greece', 'Europe/Athens', 39.71, 21.63, 'January 2016', 'Stathis floros, CC BY-SA 4.0', 'Meteora%27s_monastery_2.jpg', 'thumb/7/7c/Meteora%27s_monastery_2.jpg/1280px-Meteora%27s_monastery_2.jpg'],
  ['Mont-Saint-Michel, France', 'Europe/Paris', 48.64, -1.51, 'September 2018', 'Amaustan, CC BY-SA 4.0', 'Mont-Saint-Michel_vu_du_ciel.jpg', 'thumb/7/78/Mont-Saint-Michel_vu_du_ciel.jpg/1280px-Mont-Saint-Michel_vu_du_ciel.jpg'],
  ['Mount Fuji, Japan', 'Asia/Tokyo', 35.36, 138.73, 'December 2021', 'Suicasmo, CC BY-SA 4.0', 'View_of_Mount_Fuji_from_%C5%8Cwakudani_20211202.jpg', 'thumb/f/f8/View_of_Mount_Fuji_from_%C5%8Cwakudani_20211202.jpg/1280px-View_of_Mount_Fuji_from_%C5%8Cwakudani_20211202.jpg'],
  ['Portofino, Italy', 'Europe/Rome', 44.3, 9.21, 'June 2025', 'Quintin Soloviev, CC BY 4.0', 'Portofino%2C_Italy_2025.jpg', 'thumb/b/b6/Portofino%2C_Italy_2025.jpg/1280px-Portofino%2C_Italy_2025.jpg'],
  ['Reine, Norway', 'Europe/Oslo', 67.93, 13.09, 'September 2010', 'Ximonic (Simo Räsänen), CC BY-SA 3.0', 'Reine_at_Reinefjorden%2C_2010_September.jpg', 'thumb/d/d9/Reine_at_Reinefjorden%2C_2010_September.jpg/1280px-Reine_at_Reinefjorden%2C_2010_September.jpg'],
  ['Rio de Janeiro, Brazil', 'America/Sao_Paulo', -22.91, -43.21, 'May 2011', 'Rafael Rabello de Barros, CC BY-SA 3.0', 'Cidade_Maravilhosa.jpg', 'thumb/9/98/Cidade_Maravilhosa.jpg/1280px-Cidade_Maravilhosa.jpg'],
  ['Salar de Uyuni, Bolivia', 'America/La_Paz', -20.13, -67.49, 'November 2004', 'Anouchka Unel, FAL', 'Salar_Uyuni_au01.jpg', '4/4a/Salar_Uyuni_au01.jpg'],
  ['Sigiriya, Sri Lanka', 'Asia/Colombo', 7.96, 80.76, 'February 2016', 'Wrobell, CC BY-SA 3.0', 'Sigiriya_%28141688197%29.jpeg', 'thumb/e/e6/Sigiriya_%28141688197%29.jpeg/1280px-Sigiriya_%28141688197%29.jpeg'],
  ['Skellig Michael, Kerry', 'Europe/Dublin', 51.77, -10.54, 'May 2007', 'Jerzy Strzelecki, CC BY-SA 3.0', 'Skellig_Michael03%28js%29.jpg', 'thumb/d/d8/Skellig_Michael03%28js%29.jpg/1280px-Skellig_Michael03%28js%29.jpg'],
  ['The Taj Mahal, India', 'Asia/Kolkata', 27.18, 78.04, '2010', 'Yann, edited by Jim Carter, CC BY-SA 4.0', 'Taj_Mahal_%28Edited%29.jpeg', 'thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/1280px-Taj_Mahal_%28Edited%29.jpeg'],
  ['The Twelve Apostles, Australia', 'Australia/Melbourne', -38.67, 143.1, 'March 2011', 'Michael J Fromholtz, CC BY-SA 4.0', 'The_Twelve_Apostles_2011.jpg', 'thumb/e/e4/The_Twelve_Apostles_2011.jpg/1280px-The_Twelve_Apostles_2011.jpg'],
  ['Whitehaven Beach, Australia', 'Australia/Brisbane', -20.28, 149.04, 'October 2011', 'Slug69, CC BY-SA 2.0', 'Whitehaven_Beach%2C_Whitsunday_Island%2C_Queensland.jpg', 'thumb/8/8f/Whitehaven_Beach%2C_Whitsunday_Island%2C_Queensland.jpg/1280px-Whitehaven_Beach%2C_Whitsunday_Island%2C_Queensland.jpg'],
  ['Zhangjiajie, China', 'Asia/Shanghai', 29.35, 110.44, '', 'chensiyuan, CC BY-SA 4.0', '1_tianzishan_wulingyuan_zhangjiajie_2012.jpg', 'thumb/7/77/1_tianzishan_wulingyuan_zhangjiajie_2012.jpg/1280px-1_tianzishan_wulingyuan_zhangjiajie_2012.jpg'],
  ['Bagan, Myanmar', 'Asia/Yangon', 21.17, 94.86, 'August 2007', 'Corto Maltese 1999, CC BY 2.0', 'Bagan%2C_Burma.jpg', 'thumb/8/89/Bagan%2C_Burma.jpg/1280px-Bagan%2C_Burma.jpg'],
  ['Bruges, Belgium', 'Europe/Brussels', 51.21, 3.22, 'April 2016', 'Zairon, CC BY-SA 4.0', 'Br%C3%BCgge_Blick_vom_Belfried_4.jpg', 'thumb/9/9a/Br%C3%BCgge_Blick_vom_Belfried_4.jpg/1280px-Br%C3%BCgge_Blick_vom_Belfried_4.jpg'],
  ['Bryce Canyon, Utah', 'America/Denver', 37.64, -112.17, 'November 2018', 'King of Hearts, CC BY-SA 4.0', 'Inspiration_Point_Bryce_Canyon_November_2018_panorama.jpg', 'thumb/c/c3/Inspiration_Point_Bryce_Canyon_November_2018_panorama.jpg/1280px-Inspiration_Point_Bryce_Canyon_November_2018_panorama.jpg'],
  ['Geirangerfjord, Norway', 'Europe/Oslo', 62.12, 7.13, 'July 2010', 'Andreas Trepte, CC BY-SA 2.5', 'Geirangerfjord_.jpg', 'thumb/4/46/Geirangerfjord_.jpg/1280px-Geirangerfjord_.jpg'],
  ['Kotor, Montenegro', 'Europe/Podgorica', 42.43, 18.77, 'July 2009', 'Ggia, CC BY-SA 3.0', '20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg', 'thumb/2/26/20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg/1280px-20090719_Crkva_Gospa_od_Zdravlja_Kotor_Bay_Montenegro.jpg'],
  ['Manarola, Italy', 'Europe/Rome', 44.1, 9.75, 'September 2023', 'Timothy A. Gonsalves, CC BY-SA 4.0', 'Manarola_NW_Cinque_Terre_Sep23_A7C_07233.jpg', 'thumb/e/e9/Manarola_NW_Cinque_Terre_Sep23_A7C_07233.jpg/1280px-Manarola_NW_Cinque_Terre_Sep23_A7C_07233.jpg'],
  ['Matera, Italy', 'Europe/Rome', 40.67, 16.61, 'April 2025', 'Benjamin Smith, CC BY-SA 4.0', 'Matera_-_View_from_Sant%27Agostino.jpg', 'thumb/7/7f/Matera_-_View_from_Sant%27Agostino.jpg/1280px-Matera_-_View_from_Sant%27Agostino.jpg'],
  ['McMurdo Station, Antarctica', 'Antarctica/McMurdo', -77.85, 166.67, 'February 2017', 'owamux, CC BY 2.0', 'McMurdo_Station_From_The_Top_Of_Observation_Hill.jpg', 'thumb/a/ac/McMurdo_Station_From_The_Top_Of_Observation_Hill.jpg/1280px-McMurdo_Station_From_The_Top_Of_Observation_Hill.jpg'],
  ['Monument Valley, Arizona', 'America/Denver', 36.98, -110.1, 'September 2015', 'Domenico Convertini, CC BY-SA 2.0', 'Monument_Valley%2C_Utah%2C_USA_%2823611451292%29.jpg', 'thumb/7/78/Monument_Valley%2C_Utah%2C_USA_%2823611451292%29.jpg/1280px-Monument_Valley%2C_Utah%2C_USA_%2823611451292%29.jpg'],
  ['Moraine Lake, Canada', 'America/Edmonton', 51.32, -116.19, 'September 2005', 'Gorgo, Public domain', 'Moraine_Lake_17092005.jpg', 'thumb/c/c5/Moraine_Lake_17092005.jpg/1280px-Moraine_Lake_17092005.jpg'],
  ['Mostar, Bosnia', 'Europe/Sarajevo', 43.34, 17.81, 'May 2019', 'Bernard Gagnon, CC BY-SA 4.0', 'Stari_Most_viewed_from_North.jpg', 'thumb/4/45/Stari_Most_viewed_from_North.jpg/1280px-Stari_Most_viewed_from_North.jpg'],
  ['Mount Everest, Nepal', 'Asia/Kathmandu', 27.99, 86.93, 'November 2012', 'Rdevany, CC BY-SA 3.0', 'Mt._Everest_from_Gokyo_Ri_November_5%2C_2012.jpg', 'thumb/1/15/Mt._Everest_from_Gokyo_Ri_November_5%2C_2012.jpg/1280px-Mt._Everest_from_Gokyo_Ri_November_5%2C_2012.jpg'],
  ['Pokhara, Nepal', 'Asia/Kathmandu', 28.21, 83.95, 'October 2014', 'Jmhullot, CC BY-SA 3.0', 'Phewa_lake%2C_Pokhara.jpg', 'thumb/b/b7/Phewa_lake%2C_Pokhara.jpg/1280px-Phewa_lake%2C_Pokhara.jpg'],
  ['Uluru, Australia', 'Australia/Darwin', -25.34, 131.04, 'May 2021', 'Ek2030372672, CC BY-SA 4.0', 'ULURU.jpg', 'thumb/a/a8/ULURU.jpg/1280px-ULURU.jpg'],
  ['Valparaíso, Chile', 'America/Santiago', -33.05, -71.62, 'December 2022', 'Julia Sumangil, CC BY-SA 4.0', 'Historic_Quarter_of_the_Seaport_City_of_Valpara%C3%ADso_04.jpg', 'd/dd/Historic_Quarter_of_the_Seaport_City_of_Valpara%C3%ADso_04.jpg'],
  ['Yosemite Valley, California', 'America/Los_Angeles', 37.72, -119.65, 'May 2013', 'Diliff, CC BY-SA 3.0', 'Tunnel_View%2C_Yosemite_Valley%2C_Yosemite_NP_-_Diliff.jpg', 'thumb/1/13/Tunnel_View%2C_Yosemite_Valley%2C_Yosemite_NP_-_Diliff.jpg/1280px-Tunnel_View%2C_Yosemite_Valley%2C_Yosemite_NP_-_Diliff.jpg']
];

const VIEWS = [
  ...ALPS.map(([id, name, city, lat, lon]) => ({
    id,
    name,
    zone: 'Europe/' + city,
    lat,
    lon,
    live: true,
    credit: 'www.foto-webcam.eu',
    link: `https://www.foto-webcam.eu/webcam/${id}/`,
    src: `https://www.foto-webcam.eu/webcam/${id}/current/1200.jpg`
  })),
  ...VOLCANOES.map(([id, name, zone, lat, lon, src]) => ({
    id,
    name,
    zone,
    lat,
    lon,
    live: true,
    credit: 'US Geological Survey',
    link: id === 'ylake' ? 'https://www.usgs.gov/volcanoes/yellowstone/multimedia/webcams' : `https://www.usgs.gov/observatories/hvo/multimedia/webcams?cam=${id}`,
    src
  })),
  ...PHOTOS.map(([name, zone, lat, lon, when, credit, page, file]) => ({
    id: name,
    name,
    zone,
    lat,
    lon,
    live: false,
    when,
    credit,
    link: 'https://commons.wikimedia.org/wiki/File:' + page,
    src: 'https://upload.wikimedia.org/wikipedia/commons/' + file
  }))
];
