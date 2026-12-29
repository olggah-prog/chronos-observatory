// What old books say about the weather, in our own words. The rules themselves are worked out by the server (old_weather.py).

// Kinds of weather, as nouns, so that they can stand in any order.
export const WEATHER_WORDS = {
  mild: 'mild weather', fair: 'fair weather', warm: 'warmth', hot: 'heat', sultry: 'sultry heat', fiery: 'scorching heat', dry: 'dry air', drought: 'drought',
  cold: 'cold', frost: 'frost', snow: 'snow', damp: 'damp', rain: 'rain', showers: 'plentiful showers', drizzle: 'drizzle', rain_or_snow: 'either rain or snow', south_rain: 'rain from the south', hail: 'hail',
  thunder: 'thunderstorms', storm: 'stormy weather', sea_storm: 'storms at sea', clouds: 'clouds', gloom: 'gloom', fog: 'fog', changeable: 'changeable weather', change: 'a change of the weather', wintry: 'wintry air',
  wind: 'wind', gale: 'strong wind', winter_wind: 'wintry winds', wind_week: 'wind for seven days', sudden_wind: 'sudden gusts', hot_wind: 'hot winds', damp_wind: 'damp winds',
  north: 'north wind', south: 'south wind', west: 'west wind', bird_winds: 'cold spring winds, called bird winds',
  heat: 'stifling heat', etesian: 'the steady summer winds begin', etesian_end: 'the steady summer winds cease',
  unhealthy: 'unhealthy air', harm: 'damage', quake: 'earthquakes',
}

// Tetrabiblos II.11: the whole sign, its three parts, and what is north and south of the ecliptic in it.
export const PTOLEMY_SIGNS = [
  { whole: ['thunder', 'hail'], parts: [['rain', 'wind'], ['mild'], ['hot', 'unhealthy']], north: ['hot', 'harm'], south: ['frost', 'cold'] },
  { whole: ['warm'], parts: [['quake', 'wind', 'fog'], ['damp', 'cold'], ['fiery', 'thunder']], north: ['mild'], south: ['changeable'] },
  { whole: ['mild'], parts: [['damp', 'harm'], ['mild'], ['changeable']], north: ['wind', 'quake'], south: ['dry'] },
  { whole: ['fair', 'warm'], parts: [['sultry', 'quake', 'fog'], ['mild'], ['wind']], north: ['fiery', 'dry'], south: ['fiery', 'dry'] },
  { whole: ['sultry'], parts: [['sultry', 'unhealthy'], ['mild'], ['damp', 'harm']], north: ['changeable', 'fiery'], south: ['damp'] },
  { whole: ['damp', 'thunder'], parts: [['warm', 'harm'], ['mild'], ['rain']], north: ['wind'], south: ['mild'] },
  { whole: ['changeable'], parts: [['mild'], ['mild'], ['rain']], north: ['wind'], south: ['damp', 'unhealthy'] },
  { whole: ['thunder', 'fiery'], parts: [['snow'], ['mild'], ['quake']], north: ['hot'], south: ['damp'] },
  { whole: ['wind'], parts: [['damp'], ['mild'], ['fiery']], north: ['wind'], south: ['damp', 'changeable'] },
  { whole: ['damp'], parts: [['hot', 'harm'], ['mild'], ['storm', 'rain']], north: ['damp', 'harm'], south: ['damp', 'harm'] },
  { whole: ['cold', 'rain'], parts: [['damp'], ['mild'], ['wind']], north: ['hot'], south: ['clouds'] },
  { whole: ['cold', 'wind'], parts: [['mild'], ['damp'], ['hot']], north: ['wind'], south: ['rain'] },
]

// Tetrabiblos II.8
export const PTOLEMY_PLANETS = {
  Saturn: ['cold', 'fog', 'gloom', 'snow'],
  Jupiter: ['mild', 'damp_wind'],
  Mars: ['hot_wind', 'thunder', 'drought'],
  Venus: ['fair', 'damp_wind', 'showers'],
  Mercury: ['sudden_wind', 'thunder', 'dry'],
}

// Krishi-Parashara: the ruler of the year
export const RAIN_OF_YEAR = {
  Sun: 'moderate rain', Moon: 'heavy rain', Mars: 'little rain', Mercury: 'very good rain', Jupiter: 'enough rain', Venus: 'the best rain', Saturn: 'drought and dust',
}

// The pentads of the weather, by the degree of the Sun at which they begin.
export const PENTADS = {
  5: { chinese: '雷乃發聲', name: 'Thunder raises its voice' },
  10: { chinese: '始電', name: 'The first lightning' },
  25: { chinese: '虹始見', name: 'The rainbow is seen for the first time' },
  105: { chinese: '溫風至', name: 'Warm winds come' },
  125: { chinese: '土潤溽暑', name: 'The soil is wet and the heat steamy' },
  130: { chinese: '大雨時行', name: 'Great rains pass over from time to time' },
  135: { chinese: '涼風至', name: 'Cool winds come' },
  140: { chinese: '白露降', name: 'White dew falls' },
  155: { chinese: '天地始肅', name: 'Heaven and earth begin to turn cold' },
  180: { chinese: '雷始收聲', name: 'Thunder falls silent' },
  190: { chinese: '水始涸', name: 'The waters begin to dry up' },
  225: { chinese: '水始冰', name: 'Water begins to freeze' },
  230: { chinese: '地始凍', name: 'The ground begins to freeze' },
  240: { chinese: '虹藏不見', name: 'The rainbow hides' },
  245: { chinese: '天氣上騰地氣下降', name: 'The breath of heaven rises, that of the earth sinks' },
  250: { chinese: '閉塞而成冬', name: 'All is closed, and it is winter' },
  310: { chinese: '水澤腹堅', name: 'The ice is thick to the middle of the lakes' },
  315: { chinese: '東風解凍', name: 'The east wind melts the ice' },
}

// The four days that can begin a Maya year: by Landa for the 16th century, and by the Dresden Codex, where the year begins a day earlier in the row.
export const MAYA_YEARS = {
  "K'an": { short: 'A good year with water', landa: 'a good year, with a sign of water', codex: 'drought and death' },
  Muluk: { short: 'A good year, but little water is feared', landa: 'a good year, though little water was feared, and maize that sprouts too early', codex: 'plenty of food and maize' },
  Ix: { short: 'Little water and great heat', landa: 'little water and great heat that withers the maize', codex: 'drought and sudden fire' },
  Kawak: { short: 'Great heat, a bad year', landa: 'a very bad year, with heat that kills the maize, and ants and birds that eat the seed', codex: 'power and maize' },
}
