// Use explicit 24-hour fields. Native time inputs follow the device's 12/24-hour preference.
const numbers = count => Array.from({length:count}, (_,i) => String(i).padStart(2,'0'));
const hours = numbers(24), minutes = numbers(60);

export function stormTime({jsx,jsxs}, value, label, onChange, language) {
  const [hour,minute] = value.split(':');
  const names = new Intl.DisplayNames(language || 'en', {type:'dateTimeField'});
  const field = (part, current, values, change) => jsx('select', {
    className:'input num',
    style:{width:'auto',minWidth:'3.6rem',paddingInline:'0.35rem',fontSize:'16px'},
    'aria-label':label+' · '+names.of(part),
    value:current,
    onChange:event=>change(event.target.value),
    children:values.map(n=>jsx('option',{value:n,children:n},n))
  });
  return jsxs('span',{
    className:'storm-time',role:'group','aria-label':label,dir:'ltr',
    style:{display:'inline-flex',alignItems:'center',gap:'3px'},
    children:[
      field('hour',hour,hours,next=>onChange(next+':'+minute)),
      jsx('span',{'aria-hidden':true,children:':'}),
      field('minute',minute,minutes,next=>onChange(hour+':'+next))
    ]
  });
}
