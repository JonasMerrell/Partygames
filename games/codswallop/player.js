// Codswallop phone styling: Victorian reporter's pocket notepad & telegraph slip.
export default function () {
  document.body.classList.add('cw-phone');
  if (document.getElementById('cw-phone-css')) return;
  const css = Object.assign(document.createElement('style'), { id: 'cw-phone-css' });
  css.textContent = `
    body.cw-phone {
      background: radial-gradient(circle at 50% 0%, #f7efe0 0%, #e6d7b9 100%) !important;
      color: #211912 !important;
      font-family: Georgia, "Palatino Linotype", "Times New Roman", serif !important;
    }
    body.cw-phone .top { border-bottom: 2px double #5a4630; }
    body.cw-phone .top .code, body.cw-phone .sub, body.cw-phone .wait { color: #5c4b37; }
    body.cw-phone h2 { color: #1b140e; border-bottom: 2px solid #211912; padding-bottom: 6px; text-transform: uppercase; letter-spacing: .04em; }
    body.cw-phone input, body.cw-phone textarea {
      background: #fdf9f0 !important; color: #1b140e !important;
      border: 2px solid #5a4630 !important; border-radius: 6px !important;
      box-shadow: inset 0 2px 5px rgba(33,25,18,.12);
    }
    body.cw-phone .choice {
      background: #fdf9f0; color: #211912; border: 2px dashed #6b563d; border-radius: 8px;
      box-shadow: 3px 3px 0 rgba(33,25,18,.18);
    }
    body.cw-phone .choice:active, body.cw-phone .choice.on {
      background: #f2dfb8; border-color: #9e1f24; border-style: solid;
    }
    body.cw-phone button.big {
      background: #9e1f24; color: #fdf8ec; border: 2px solid #211912; border-radius: 6px;
      box-shadow: 0 4px 0 #211912; font-family: Georgia, serif; letter-spacing: .05em; text-transform: uppercase;
    }
    body.cw-phone button.ghost {
      border: 2px dashed #5a4630; color: #3a2d1f; border-radius: 6px;
    }
  `;
  document.head.append(css);
}
