/**
 * Turns a MET Norway symbol code (e.g. "lightrainshowers_day", "heavyrainandthunder", "fog")
 * into what the weather card animates: cloud cover, rain/sleet/snow, its strength, thunder, fog.
 */
export type Sky='clear'|'fair'|'partly'|'cloudy'|'overcast'|'fog';
export type Precip='none'|'rain'|'sleet'|'snow';
export type WeatherEffect={sky:Sky;precip:Precip;intensity:0|1|2|3;thunder:boolean;showers:boolean};

export const CALM:WeatherEffect={sky:'clear',precip:'none',intensity:0,thunder:false,showers:false};

export function weatherEffect(symbol:string|null|undefined):WeatherEffect{
 if(!symbol)return CALM;
 const base=symbol.toLowerCase().replace(/_(day|night|polartwilight)$/,'');
 const thunder=base.includes('thunder');
 const precip:Precip=base.includes('snow')?'snow':base.includes('sleet')?'sleet':base.includes('rain')?'rain':'none';
 const showers=base.includes('showers');
 const intensity=(precip==='none'?(thunder?2:0):base.startsWith('heavy')?3:base.startsWith('light')?1:2) as 0|1|2|3;
 let sky:Sky='clear';
 if(base==='fog')sky='fog';
 else if(precip!=='none'||thunder)sky=showers?'cloudy':'overcast';
 else if(base==='fair')sky='fair';
 else if(base==='partlycloudy')sky='partly';
 else if(base==='cloudy')sky='cloudy';
 return{sky,precip,intensity,thunder,showers};
}
