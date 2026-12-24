"""Parse human date input without locale-dependent or timezone-dependent guesses."""
import re
from datetime import date

MONTHS = [('january','jan','stycznia','styczen'),('february','feb','lutego','luty'),
 ('march','mar','marca','marzec'),('april','apr','kwietnia','kwiecien'),('may','maja','maj'),
 ('june','jun','czerwca','czerwiec'),('july','jul','lipca','lipiec'),('august','aug','sierpnia','sierpien'),
 ('september','sep','sept','wrzesnia','wrzesien'),('october','oct','pazdziernika','pazdziernik'),
 ('november','nov','listopada','listopad'),('december','dec','grudnia','grudzien')]
MONTHS=[(*names,short) for names,short in zip(MONTHS,('sty','lut','mar','kwi','maj','cze','lip','sie','wrz','paz','lis','gru'))]

def parse_date(value):
    import unicodedata
    if not isinstance(value,str):raise ValueError('Invalid date')
    value=value.strip()
    if not value:return ''
    text=''.join(c for c in unicodedata.normalize('NFD',value.casefold().replace('ł','l')) if not unicodedata.combining(c))
    text=re.sub(r'[,.\s]+',' ',text).strip() if re.search(r'[a-z]',text) else re.sub(r'[,\s]+',' ',text).strip().rstrip('.')
    numbers=re.fullmatch(r'(\d{1,4})[./\- ](\d{1,2})[./\- ](\d{1,4})',text)
    if numbers:
        a,b,c=numbers.groups()
        if len(a)==4:year,month,day=int(a),int(b),int(c)
        elif len(c)==4:
            year=int(c);day,month=int(a),int(b)
            if month>12 and day<=12:day,month=month,day
        else:raise ValueError('Use a four-digit year')
    else:
        tokens=re.split(r'[\s/\-]+',text)
        if len(tokens)!=3:raise ValueError('Invalid date')
        months={name:i for i,names in enumerate(MONTHS,1) for name in names}
        month_tokens=[token for token in tokens if token in months]
        year_tokens=[token for token in tokens if re.fullmatch(r'\d{4}',token)]
        if len(month_tokens)!=1 or len(year_tokens)!=1:raise ValueError('Invalid date')
        month=months[month_tokens[0]];year=int(year_tokens[0])
        day_tokens=[token for token in tokens if token not in (month_tokens[0],year_tokens[0])]
        if len(day_tokens)!=1 or not re.fullmatch(r'\d{1,2}',day_tokens[0]):raise ValueError('Invalid day')
        day=int(day_tokens[0])
    return date(year,month,day).isoformat()
