import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Heading2,
  List,
  Link2,
  ImagePlus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  Palette,
} from "lucide-react";
import { uploadImage } from "../services/api.js";
import { useToast } from "./ui/index.js";
const B = ({ icon: I, l, onClick, text, disabled }) => (
  <button
    type="button"
    className="btn btn-ghost btn-sm"
    aria-label={l}
    title={l}
    disabled={disabled}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
  >
    <I size={16} strokeWidth={1.75} />
    {text}
  </button>
);
// Editor de texto: negrito, título, lista, link e imagem. Clique numa imagem para colocá-la ao lado do texto (esquerda/direita), centralizar ou mudar o tamanho.
export default function RichEditor({
  label = "Conteúdo",
  value = "",
  onChange,
}) {
  const ed = useRef(null),
    file = useRef(null),
    saved = useRef(null),
    toast = useToast();
  const [img, setImg] = useState(null);
  useEffect(() => {
    ed.current.innerHTML = value;
  }, []); // só no início; a página só monta o editor depois de carregar o texto
  const emit = () => onChange && onChange(ed.current.innerHTML);
  const cmd = (name, arg) => {
    ed.current.focus();
    document.execCommand(name, false, arg);
    emit();
  };
  const saveSelection = () => {
    const selection = window.getSelection();
    saved.current =
      selection?.rangeCount && ed.current.contains(selection.anchorNode)
        ? selection.getRangeAt(0).cloneRange()
        : null;
  };
  const applyColor = (e) => {
    const selection = window.getSelection();
    ed.current.focus();
    if (
      saved.current &&
      ed.current.contains(saved.current.commonAncestorContainer)
    ) {
      selection.removeAllRanges();
      selection.addRange(saved.current);
    }
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("foreColor", false, e.target.value);
    document.execCommand("styleWithCSS", false, false);
    emit();
  };
  const link = () => {
    const url = window.prompt("Endereço do link (começando com https://)");
    if (url && /^https?:\/\//i.test(url)) cmd("createLink", url);
  };
  const pick = () => {
    const s = window.getSelection();
    saved.current =
      s.rangeCount && ed.current.contains(s.anchorNode)
        ? s.getRangeAt(0).cloneRange()
        : null;
    file.current.click();
  };
  const insert = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const url = await uploadImage(f);
      const el = ed.current;
      el.focus();
      const s = window.getSelection();
      s.removeAllRanges();
      if (saved.current) s.addRange(saved.current);
      else {
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(false);
        s.addRange(r);
      }
      document.execCommand("insertImage", false, url);
      emit();
    } catch (er) {
      toast(er.message, "error");
    }
  };
  const click = (e) => {
    if (img) img.style.outline = "";
    if (e.target.tagName === "IMG") {
      e.target.style.outline = "2px solid var(--primary)";
      setImg(e.target);
    } else setImg(null);
  };
  const align = (a) => {
    if (!img) return;
    img.classList.remove("img-left", "img-right", "img-center");
    img.classList.add("img-" + a);
    emit();
  };
  const size = () => {
    if (!img) return;
    const o = ["img-sm", "img-md", "img-lg"];
    const cur = o.findIndex((c) => img.classList.contains(c));
    img.classList.remove(...o);
    img.classList.add(o[((cur < 0 ? 2 : cur) + 1) % 3]);
    emit();
  };
  return (
    <div className="field">
      <label>{label}</label>
      <div className="editor-tb">
        <B icon={Bold} l="Negrito" onClick={() => cmd("bold")} />
        <B
          icon={Heading2}
          l="Título"
          onClick={() => cmd("formatBlock", "h2")}
        />
        <B icon={List} l="Lista" onClick={() => cmd("insertUnorderedList")} />
        <B icon={Link2} l="Link" onClick={link} />
        <label
          className="btn btn-ghost btn-sm editor-color"
          title="Cor do texto"
          onMouseDown={saveSelection}
        >
          <Palette size={16} strokeWidth={1.75} />
          <input
            type="color"
            aria-label="Cor do texto"
            defaultValue="#000000"
            onChange={applyColor}
          />
        </label>
        <B icon={ImagePlus} l="Inserir imagem" text="Imagem" onClick={pick} />
        <B
          icon={AlignLeft}
          l="Imagem à esquerda, com o texto ao lado"
          disabled={!img}
          onClick={() => align("left")}
        />
        <B
          icon={AlignCenter}
          l="Imagem centralizada"
          disabled={!img}
          onClick={() => align("center")}
        />
        <B
          icon={AlignRight}
          l="Imagem à direita, com o texto ao lado"
          disabled={!img}
          onClick={() => align("right")}
        />
        <B
          icon={Maximize2}
          l="Mudar o tamanho da imagem"
          disabled={!img}
          onClick={size}
        />
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={insert}
        />
      </div>
      <div
        ref={ed}
        className="editor-area prose"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label={label}
        onInput={emit}
        onClick={click}
      />
      <span className="hint">
        Dica: clique em uma imagem para colocá-la ao lado do texto ou mudar o
        tamanho.
      </span>
    </div>
  );
}
