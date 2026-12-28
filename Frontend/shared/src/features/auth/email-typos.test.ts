import { looksLikeEmail, suggestEmailFix } from './email-typos';

it('offers .com for a mistyped ending', () => {
  expect(suggestEmailFix('pia@gmail.con')).toBe('pia@gmail.com');
  expect(suggestEmailFix('pia@company.cmo')).toBe('pia@company.com');
});

it('fixes the big services’ names, and their endings', () => {
  expect(suggestEmailFix('pia@gmial.com')).toBe('pia@gmail.com');
  expect(suggestEmailFix('pia@yahoo.co')).toBe('pia@yahoo.com');
  expect(suggestEmailFix('Pia.Reyes@Hotmial.con')).toBe('Pia.Reyes@hotmail.com');
});

it('leaves a right address, and one it can’t judge, alone', () => {
  expect(suggestEmailFix('pia@gmail.com')).toBeNull();
  expect(suggestEmailFix('pia@usc.edu.ph')).toBeNull();
  expect(suggestEmailFix('pia@shop.co')).toBeNull();
  expect(suggestEmailFix('not an email')).toBeNull();
});

it('wants a real ending of letters', () => {
  expect(looksLikeEmail('pia@gmail.com')).toBe(true);
  expect(looksLikeEmail('pia@gmail.c')).toBe(false);
  expect(looksLikeEmail('pia@gmail')).toBe(false);
});
