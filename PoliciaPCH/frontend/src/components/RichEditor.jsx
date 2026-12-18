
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
  Plus,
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

const textColorRows = [
  [
    "#000000", "#434343", "#666666", "#999999", "#b7b7b7",
    "#cccccc", "#d9d9d9", "#eeeeee", "#f3f3f3", "#ffffff",
  ],
  [
    "#980000", "#ff0000", "#ff9900", "#ffff00", "#00ff00",
    "#00ffff", "#4a86e8", "#0000ff", "#9900ff", "#ff00ff",
  ],
  [
    "#e6b8af", "#f4cccc", "#fce5cd", "#fff2cc", "#d9ead3",
    "#d0e0e3", "#cfe2f3", "#d9d2e9", "#ead1dc", "#f4cccc",
  ],
  [
    "#dd7e6b", "#ea9999", "#f9cb9c", "#ffe599", "#b6d7a8",
    "#a2c4c9", "#9fc5e8", "#b4a7d6", "#d5a6bd", "#ea9999",
  ],
  [
    "#cc4125", "#e06666", "#f6b26b", "#ffd966", "#93c47d",
    "#76a5af", "#6fa8dc", "#8e7cc3", "#c27ba0", "#e06666",
  ],
  [
    "#a61c00", "#cc0000", "#e69138", "#f1c232", "#6aa84f",
    "#45818e", "#3d85c6", "#674ea7", "#a64d79", "#cc0000",
  ],
  [
    "#85200c", "#990000", "#b45f06", "#bf9000", "#38761d",
    "#134f5c", "#0b5394", "#351c75", "#741b47", "#990000",
  ],
];

export default function RichEditor({
  label = "Conteúdo",
  value = "",
  onChange,
}) {
  const ed = useRef(null);
  const file = useRef(null);
  const saved = useRef(null);
  const colorSelection = useRef(null);
  const colorWrap = useRef(null);
  const colorButton = useRef(null);
  const toast = useToast();
  const pendingUploads = useRef(new Set());

  const colorMenuId = useId();
  const customColorInputId = `${colorMenuId}-custom`;

  const [img, setImg] = useState(null);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [hasTextSelection, setHasTextSelection] = useState(false);
  const [activeColor, setActiveColor] = useState("#111827");
  const [customColor, setCustomColor] = useState("#1d4ed8");
  const [customColors, setCustomColors] = useState([]);
  const [hasPendingCustomColor, setHasPendingCustomColor] = useState(false);
  const [colorStatus, setColorStatus] = useState("");

  useEffect(() => {
    if (ed.current) ed.current.innerHTML = value;
  }, []);

  useEffect(() => {
    if (!colorMenuOpen) return;

    const closeOutside = (event) => {
      if (!colorWrap.current?.contains(event.target)) {
        setColorMenuOpen(false);
      }
    };

    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setColorMenuOpen(false);
        colorButton.current?.focus();
      }
    };

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [colorMenuOpen]);

  useEffect(() => {
    return () => {
      pendingUploads.current.forEach((item) => {
        item.cancelled = true;
        URL.revokeObjectURL(item.preview);
      });
      pendingUploads.current.clear();
    };
  }, []);

  const emit = () => {
    if (onChange && ed.current) {
      onChange(ed.current.innerHTML);
    }
  };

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

  const addCustomColor = () => {
    const color = customColor.toLowerCase();

    setCustomColors((colors) =>
      colors.includes(color) ? colors : [...colors, color],
    );

    setHasPendingCustomColor(false);

    if (
      hasTextSelection &&
      colorSelection.current &&
      ed.current.contains(colorSelection.current.commonAncestorContainer)
    ) {
      applyColor(color);
    } else {
      setColorStatus(
        "Cor personalizada adicionada. Selecione um trecho para aplicá-la.",
      );
    }
  };

  const link = () => {
    const url = window.prompt("Endereço do link (começando com https://)");

    if (url && /^https?:\/\//i.test(url)) {
      cmd("createLink", url);
    }
  };

  const pick = () => {
    const selection = window.getSelection();

    saved.current =
      selection?.rangeCount && ed.current.contains(selection.anchorNode)
        ? selection.getRangeAt(0).cloneRange()
        : null;

    file.current.click();
  };

  const insert = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";

    if (!f) return;

    if (!f.type.startsWith("image/")) {
      toast("Selecione um arquivo de imagem válido.", "error");
      return;
    }

    const preview = URL.createObjectURL(f);
    const el = ed.current;

    try {
      el.focus();

      const selection = window.getSelection();
      selection.removeAllRanges();

      if (saved.current) {
        selection.addRange(saved.current);
      } else {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        selection.addRange(range);
      }

      const image = document.createElement("img");
      image.src = preview;
      image.alt = f.name;
      image.dataset.pendingUpload = "true";

      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(image);

      const afterImage = document.createRange();
      afterImage.setStartAfter(image);
      afterImage.collapse(true);
      selection.removeAllRanges();
      selection.addRange(afterImage);

      emit();

      const pending = {
        preview,
        image,
        cancelled: false,
      };

      pendingUploads.current.add(pending);

      try {
        const url = await uploadImage(f);

        if (pending.cancelled) return;

        if (image.isConnected) {
          image.src = url;
          delete image.dataset.pendingUpload;
          emit();
        }

      } catch (error) {
        if (pending.cancelled) return;

        image.remove();
        emit();
        toast(error.message, "error");

      } finally {
        pendingUploads.current.delete(pending);
        URL.revokeObjectURL(preview);
      }

    } catch (error) {
      URL.revokeObjectURL(preview);
      toast("Não foi possível inserir a imagem no editor.", "error");
    }
  };

  const click = (e) => {
    if (img) img.style.outline = "";

    if (e.target.tagName === "IMG") {
      e.target.style.outline = "2px solid var(--primary)";
      setImg(e.target);
    } else {
      setImg(null);
    }
  };

  const align = (a) => {
    if (!img) return;

    img.classList.remove("img-left", "img-right", "img-center");
    img.classList.add("img-" + a);
    emit();
  };

  const size = () => {
    if (!img) return;

    const options = ["img-sm", "img-md", "img-lg"];
    const current = options.findIndex((c) => img.classList.contains(c));

    img.classList.remove(...options);
    img.classList.add(options[((current < 0 ? 2 : current) + 1) % 3]);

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

              {!hasTextSelection && (
                <p className="editor-color-hint">
                  Selecione um trecho para aplicar uma cor.
                </p>
              )}

              <div
                className="editor-color-swatches"
                role="group"
                aria-label="Cores predefinidas"
              >
                {textColorRows.flatMap((row, rowIndex) =>
                  row.map((color, colorIndex) => (
                    <button
                      key={`${rowIndex}-${colorIndex}`}
                      type="button"
                      className="editor-color-swatch"
                      style={{ backgroundColor: color }}
                      aria-label={`Aplicar cor ${color}`}
                      aria-pressed={activeColor === color}
                      title={color}
                      disabled={!hasTextSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyColor(color, color)}
                    />
                  )),
                )}
              </div>

              <div
                className="editor-custom-colors"
                role="group"
                aria-label="Cores personalizadas"
              >
                <span className="editor-custom-title">
                  CORES PERSONALIZADAS
                </span>

                <div className="editor-custom-swatches">
                  {customColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className="editor-color-swatch"
                      style={{ backgroundColor: color }}
                      aria-label={`Aplicar cor personalizada ${color}`}
                      aria-pressed={activeColor === color}
                      title={color}
                      disabled={!hasTextSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyColor(color)}
                    />
                  ))}

                  {hasPendingCustomColor && (
                    <>
                      <span
                        className="editor-color-swatch editor-color-pending"
                        style={{ backgroundColor: customColor }}
                        aria-label={`Nova cor ${customColor}`}
                        title={customColor}
                      />

                      <button
                        type="button"
                        className="editor-color-add"
                        aria-label={
                          hasTextSelection
                            ? "Adicionar e aplicar cor personalizada"
                            : "Adicionar cor personalizada"
                        }
                        title="Adicionar cor personalizada"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={addCustomColor}
                      >
                        Adicionar
                      </button>
                    </>
                  )}

                  <label
                    className="editor-color-add-icon"
                    title="Adicionar cor personalizada"
                  >
                    <Plus size={16} strokeWidth={2} />

                    <input
                      id={customColorInputId}
                      className="editor-color-input"
                      type="color"
                      value={customColor}
                      aria-label="Escolher cor personalizada"
                      onChange={(e) => {
                        setCustomColor(e.target.value);
                        setHasPendingCustomColor(true);
                      }}
                    />
                  </label>
                </div>
              </div>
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
