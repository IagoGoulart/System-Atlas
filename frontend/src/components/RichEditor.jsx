import { useEffect, useId, useRef, useState } from "react";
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
const textColors = [
  { label: "Padrão", value: "#111827" },
  { label: "Vermelho", value: "#b91c1c" },
  { label: "Laranja", value: "#c2410c" },
  { label: "Âmbar", value: "#a16207" },
  { label: "Verde", value: "#15803d" },
  { label: "Turquesa", value: "#0f766e" },
  { label: "Azul", value: "#1d4ed8" },
  { label: "Roxo", value: "#6d28d9" },
  { label: "Rosa", value: "#be185d" },
];
// Editor de texto: negrito, título, lista, link e imagem. Clique numa imagem para colocá-la ao lado do texto (esquerda/direita), centralizar ou mudar o tamanho.
export default function RichEditor({
  label = "Conteúdo",
  value = "",
  onChange,
}) {
  const ed = useRef(null),
    file = useRef(null),
    saved = useRef(null),
    colorSelection = useRef(null),
    colorWrap = useRef(null),
    colorButton = useRef(null),
    toast = useToast();
  const colorMenuId = useId();
  const customColorInputId = `${colorMenuId}-custom`;
  const [img, setImg] = useState(null);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [hasTextSelection, setHasTextSelection] = useState(false);
  const [activeColor, setActiveColor] = useState("#111827");
  const [customColor, setCustomColor] = useState("#1d4ed8");
  const [colorStatus, setColorStatus] = useState("");
  useEffect(() => {
    ed.current.innerHTML = value;
  }, []); // só no início; a página só monta o editor depois de carregar o texto
  useEffect(() => {
    if (!colorMenuOpen) return;
    const closeOutside = (event) => {
      if (!colorWrap.current.contains(event.target)) setColorMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setColorMenuOpen(false);
        colorButton.current.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [colorMenuOpen]);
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
  const rememberColorSelection = () => {
    const selection = window.getSelection();
    const range =
      selection?.rangeCount &&
      !selection.isCollapsed &&
      ed.current.contains(selection.anchorNode) &&
      ed.current.contains(selection.focusNode)
        ? selection.getRangeAt(0)
        : null;
    if (range) colorSelection.current = range.cloneRange();
    else if (!colorMenuOpen) colorSelection.current = null;
    setHasTextSelection(Boolean(colorSelection.current));
  };
  const captureColorSelection = (e) => {
    rememberColorSelection();
    e.preventDefault();
  };
  const applyColor = (color, colorLabel = "personalizada") => {
    const range = colorSelection.current;
    if (!range || !ed.current.contains(range.commonAncestorContainer)) {
      setColorStatus("Selecione um trecho no editor antes de aplicar a cor.");
      return;
    }
    const selection = window.getSelection();
    if (!selection) {
      setColorStatus("Não foi possível acessar a seleção do texto.");
      return;
    }
    ed.current.focus();
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand("styleWithCSS", false, true);
    let applied = false;
    try {
      applied = document.execCommand("foreColor", false, color);
    } finally {
      document.execCommand("styleWithCSS", false, false);
    }
    if (!applied) {
      setColorStatus(
        "Não foi possível aplicar a cor. Tente selecionar o texto novamente.",
      );
      return;
    }
    emit();
    selection.collapseToEnd();
    colorSelection.current = null;
    setActiveColor(color);
    setColorMenuOpen(false);
    setHasTextSelection(false);
    setColorStatus(
      `Cor ${colorLabel.toLowerCase()} aplicada ao trecho selecionado.`,
    );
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
        <div className="editor-color-wrap" ref={colorWrap}>
          <button
            ref={colorButton}
            type="button"
            className="btn btn-ghost btn-sm editor-color"
            aria-label="Cor do texto"
            aria-expanded={colorMenuOpen}
            aria-controls={colorMenuId}
            onMouseDown={captureColorSelection}
            onClick={() => setColorMenuOpen((open) => !open)}
          >
            <Palette size={16} strokeWidth={1.75} />
            <span>Cor</span>
            <span
              className="editor-color-preview"
              style={{ backgroundColor: activeColor }}
              aria-hidden="true"
            />
          </button>
          {colorMenuOpen && (
            <div
              className="editor-color-popover"
              id={colorMenuId}
              role="group"
              aria-label="Cores do texto"
            >
              <span className="editor-color-title">Cor do texto</span>
              {hasTextSelection ? (
                <>
                  <div className="editor-color-swatches">
                    {textColors.map(({ label: colorLabel, value }) => (
                      <button
                        key={value}
                        type="button"
                        className="editor-color-swatch"
                        style={{ backgroundColor: value }}
                        aria-label={colorLabel}
                        aria-pressed={activeColor === value}
                        title={colorLabel}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applyColor(value, colorLabel)}
                      />
                    ))}
                  </div>
                  <label
                    className="editor-custom-label"
                    htmlFor={customColorInputId}
                  >
                    Cor personalizada
                    <input
                      id={customColorInputId}
                      type="color"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyColor(customColor)}
                  >
                    Aplicar cor
                  </button>
                </>
              ) : (
                <p className="editor-color-hint">
                  Selecione um trecho no editor para habilitar as cores.
                </p>
              )}
            </div>
          )}
        </div>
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
        onMouseUp={rememberColorSelection}
        onKeyUp={rememberColorSelection}
      />
      <span className="hint">
        Dica: clique em uma imagem para colocá-la ao lado do texto ou mudar o
        tamanho.
      </span>
      <span className="sr-only" aria-live="polite">
        {colorStatus}
      </span>
    </div>
  );
}
