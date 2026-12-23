
import { useRef, useState, useEffect } from "react";
import {
  Upload,
  Info,
  Save,
  Trash2,
  RotateCcw,
  ImagePlus,
} from "lucide-react";
import {
  Button,
  ConfirmModal,
  Field,
  PageHeader,
  useToast,
} from "../../components/ui/index.js";
import AsyncView from "../../components/AsyncView.jsx";
import { useApi } from "../../hooks/useApi.js";
import { api, uploadImage } from "../../services/api.js";
import { useSettings } from "../../context/SettingsContext.jsx";
import LoginIntro from "../../components/LoginIntro.jsx";
import { contrast, isHex, shade, tint } from "../../utils/color.js";

const DEF_P = "#1E463A";
const DEF_S = "#2F6F5E";

function ColorField({ id, label, value, onChange, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>

      <div className="row">
        <input
          type="color"
          aria-label={`Escolher ${label}`}
          value={isHex(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          style={{
            width: 44,
            height: 40,
            padding: 2,
            border: "1px solid var(--input)",
            borderRadius: 8,
            background: "#fff",
            cursor: "pointer",
          }}
        />

        <div className="input" style={{ width: 130 }}>
          <input
            id={id}
            value={value}
            maxLength={7}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
          />
        </div>
      </div>

      {children}
    </div>
  );
}

export default function Settings() {
  const { data, loading, error, reload } = useApi("/settings");

  return (
    <>
      <PageHeader
        title="Configurações gerais"
        desc="Identidade visual, telas de entrada e banners disponíveis nos perfis."
      />

      <AsyncView loading={loading} error={error} reload={reload}>
        {data && <Form s={data} />}
      </AsyncView>
    </>
  );
}

function Form({ s }) {
  const toast = useToast();
  const app = useSettings();

  const [v, setV] = useState({
    systemName: s.systemName || "",
    institutionalText: s.institutionalText || "",
    loginTitle: s.loginTitle || "",
  });

  const [logo, setLogo] = useState(s.logoUrl || null);
  const [bg, setBg] = useState(s.loginBgUrl || null);
  const [fav, setFav] = useState(s.faviconUrl || null);

  const [logoFile, setLogoFile] = useState(null);
  const [bgFile, setBgFile] = useState(null);
  const [favFile, setFavFile] = useState(null);

  const [logoPreview, setLogoPreview] = useState(s.logoUrl || null);
  const [bgPreview, setBgPreview] = useState(s.loginBgUrl || null);
  const [favPreview, setFavPreview] = useState(s.faviconUrl || null);

  const [p, setP] = useState(s.primaryColor || DEF_P);
  const [sc, setSc] = useState(s.secondaryColor || DEF_S);

  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);

  const [profileBanners, setProfileBanners] = useState(
    s.profileBanners || [],
  );

  const [bannerName, setBannerName] = useState("");
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState(null);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerToRemove, setBannerToRemove] = useState(null);

  const bannerFileInput = useRef(null);

  // Guarda somente as URLs temporárias criadas nesta página.
  const previewUrls = useRef({
    logo: null,
    bg: null,
    fav: null,
    banner: null,
  });

  // Libera uma URL temporária específica.
  const releasePreview = (key) => {
    const url = previewUrls.current[key];

    if (url) {
      URL.revokeObjectURL(url);
      previewUrls.current[key] = null;
    }
  };

  // Cria uma nova prévia e libera a anterior.
  const selectImage = (file, key, setFile, setPreview) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast("Selecione um arquivo de imagem válido.", "error");
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast("A imagem deve ter no máximo 3 MB.", "error");
      return;
    }

    const url = URL.createObjectURL(file);

    releasePreview(key);

    previewUrls.current[key] = url;

    setFile(file);
    setPreview(url);
  };

  // Substitui uma prévia temporária por uma URL definitiva.
  const replacePreview = (key, setPreview, url) => {
    releasePreview(key);
    setPreview(url || null);
  };

  // Libera as URLs temporárias quando a página é desmontada.
  useEffect(() => {
    return () => {
      Object.values(previewUrls.current).forEach((url) => {
        if (url) {
          URL.revokeObjectURL(url);
        }
      });

      previewUrls.current = {
        logo: null,
        bg: null,
        fav: null,
        banner: null,
      };
    };
  }, []);

  const cp = isHex(p) ? contrast(p, "#FFFFFF") : 0;
  const cs = isHex(sc) ? contrast(sc, "#FFFFFF") : 0;

  const removeImage = (key, setImage, setFile, setPreview) => {
    releasePreview(key);
    setImage(null);
    setFile(null);
    setPreview(null);
  };

  const addBanner = async () => {
    const name = bannerName.trim();

    if (name.length < 2 || name.length > 40) {
      toast("Dê ao banner um nome entre 2 e 40 caracteres.", "error");
      return;
    }

    if (!bannerFile) {
      toast("Selecione uma imagem para o banner.", "error");
      return;
    }

    setBannerBusy(true);

    try {
      const imageUrl = await uploadImage(bannerFile);

      const { banner } = await api("/settings/profile-banners", {
        method: "POST",
        body: { name, imageUrl },
      });

      setProfileBanners((current) => [...current, banner]);
      setBannerName("");
      setBannerFile(null);

      replacePreview("banner", setBannerPreview, null);

      if (bannerFileInput.current) {
        bannerFileInput.current.value = "";
      }

      await app.reload();

      toast("Banner adicionado à biblioteca.");
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBannerBusy(false);
    }
  };

  const removeBanner = async () => {
    if (!bannerToRemove) return;

    setBannerBusy(true);

    try {
      await api(`/settings/profile-banners/${bannerToRemove.id}`, {
        method: "DELETE",
      });

      setProfileBanners((current) =>
        current.filter((banner) => banner.id !== bannerToRemove.id),
      );

      setBannerToRemove(null);

      await app.reload();

      toast("Banner removido. Quem o utilizava voltou ao banner padrão.");
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBannerBusy(false);
    }
  };

  const save = async () => {
    const e = {};

    if (v.systemName.trim().length < 2) {
      e.systemName = "Informe o nome do System.";
    }

    if (!isHex(p)) {
      e.p = "Use uma cor no formato #RRGGBB.";
    } else if (cp < 3) {
      e.p =
        "Esta cor é clara demais: o texto branco dos botões ficaria ilegível. Escolha uma mais escura.";
    }

    if (!isHex(sc)) {
      e.s = "Use uma cor no formato #RRGGBB.";
    } else if (cs < 1.5) {
      e.s =
        "Esta cor é clara demais e quase some em gráficos e bordas. Escolha uma mais escura.";
    }

    setErr(e);

    if (Object.keys(e).length) return;

    setBusy(true);

    try {
      const [logoUrl, loginBgUrl, faviconUrl] = await Promise.all([
        logoFile ? uploadImage(logoFile) : Promise.resolve(logo),
        bgFile ? uploadImage(bgFile) : Promise.resolve(bg),
        favFile ? uploadImage(favFile) : Promise.resolve(fav),
      ]);

      await api("/settings", {
        method: "PUT",
        body: {
          systemName: v.systemName.trim(),
          institutionalText: v.institutionalText.trim(),
          loginTitle: v.loginTitle.trim(),
          logoUrl,
          loginBgUrl,
          faviconUrl,
          primaryColor: p,
          secondaryColor: sc,
        },
      });

      setLogo(logoUrl);
      setBg(loginBgUrl);
      setFav(faviconUrl);

      setLogoFile(null);
      setBgFile(null);
      setFavFile(null);

      replacePreview("logo", setLogoPreview, logoUrl);
      replacePreview("bg", setBgPreview, loginBgUrl);
      replacePreview("fav", setFavPreview, faviconUrl);

      await app.reload();

      toast("Configurações salvas.");
    } catch (x) {
      toast(x.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const warn = (c, min) =>
    isHex(c) &&
    c < min && (
      <span className="hint" style={{ color: "var(--amber)" }}>
        Atenção: contraste baixo com texto branco ({c.toFixed(1)}:1).
      </span>
    );

  return (
    <div className="layout2">
      <section className="card">
        <div className="grid2">
          <div>
            <Field
              id="s"
              label="Nome do System"
              value={v.systemName}
              onChange={(e) =>
                setV({ ...v, systemName: e.target.value })
              }
              error={err.systemName}
              hint="É também o nome da corporação em todo o sistema."
            />

            <Field
              id="login-title"
              label="Título da tela de login"
              placeholder="Ex.: Disciplina, hierarquia e equipe"
              maxLength={60}
              value={v.loginTitle}
              onChange={(e) => setV({ ...v, loginTitle: e.target.value })}
              hint={`Frase curta, em destaque. ${v.loginTitle.length}/60`}
            />

            <div className="field">
              <label htmlFor="t">Texto institucional</label>

              <textarea
                id="t"
                className="textarea"
                rows="4"
                maxLength={300}
                value={v.institutionalText}
                onChange={(e) =>
                  setV({ ...v, institutionalText: e.target.value })
                }
              />

              <span className="hint">
                Parágrafo abaixo do título. {v.institutionalText.length}/300
              </span>
            </div>

            <div className="field">
              <span className="login-preview-label">Prévia da tela de login</span>
              <div className="login-preview" style={{ background: isHex(p) ? p : DEF_P }}>
                <LoginIntro title={v.loginTitle} text={v.institutionalText} />
              </div>
              <span className="hint">Atualiza enquanto você digita. Vale após salvar.</span>
            </div>
          </div>

          <div>
            <div className="field">
              <label>Logotipo</label>

              <div
                className="logo-prev"
                style={{ background: isHex(p) ? p : DEF_P }}
              >
                {logoPreview ? (
                  <img src={logoPreview} alt="Logotipo novo" />
                ) : (
                  <span
                    style={{
                      background: "#fff",
                      color: isHex(p) ? p : DEF_P,
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {(v.systemName || "A").charAt(0).toUpperCase()}
                  </span>
                )}

                {v.systemName || "SYSTEM ATLAS"}
              </div>

              <div className="row" style={{ flexWrap: "wrap" }}>
                <label className="btn" style={{ cursor: "pointer" }}>
                  <Upload size={16} strokeWidth={1.75} />
                  Substituir logotipo

                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files[0];
                      e.target.value = "";

                      selectImage(f, "logo", setLogoFile, setLogoPreview);
                    }}
                  />
                </label>

                {logoPreview && (
                  <button
                    className="btn btn-soft-red"
                    onClick={() =>
                      removeImage(
                        "logo",
                        setLogo,
                        setLogoFile,
                        setLogoPreview,
                      )
                    }
                  >
                    <Trash2 size={16} strokeWidth={1.75} />
                    Remover
                  </button>
                )}
              </div>

              <span
                className="hint"
                style={{ display: "block", marginTop: 8 }}
              >
                Com logotipo, o quadrado colorido com a letra some e só a sua
                imagem aparece (PNG sem fundo funciona). O menu do Dashboard e
                o painel das telas de entrada são escuros: um logotipo escuro e
                transparente pode ficar difícil de ver ali.
              </span>
            </div>
          </div>
        </div>

        <div className="field">
          <label>Favicon (ícone da aba do navegador)</label>

          <div
            className="row"
            style={{
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <div className="fav-prev">
              {favPreview || logoPreview ? (
                <img
                  src={favPreview || logoPreview}
                  alt="Prévia do favicon"
                />
              ) : (
                <span className="meta">
                  {(v.systemName || "A").charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="stack" style={{ gap: 8 }}>
              <div className="tab-prev">
                {favPreview || logoPreview ? (
                  <img src={favPreview || logoPreview} alt="" />
                ) : (
                  <i
                    style={{
                      background: isHex(p) ? p : DEF_P,
                      borderRadius: 3,
                    }}
                  />
                )}

                <span>{v.systemName || "SYSTEM ATLAS"}</span>
              </div>

              <div className="row" style={{ flexWrap: "wrap" }}>
                <label className="btn" style={{ cursor: "pointer" }}>
                  <Upload size={16} strokeWidth={1.75} />
                  {favPreview ? "Trocar favicon" : "Enviar favicon"}

                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files[0];
                      e.target.value = "";

                      selectImage(f, "fav", setFavFile, setFavPreview);
                    }}
                  />
                </label>

                {favPreview && (
                  <button
                    className="btn btn-soft-red"
                    onClick={() =>
                      removeImage(
                        "fav",
                        setFav,
                        setFavFile,
                        setFavPreview,
                      )
                    }
                  >
                    <Trash2 size={16} strokeWidth={1.75} />
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>

          <span className="hint">
            Use uma imagem quadrada (PNG, de 64×64 px ou maior). Na aba ela
            aparece minúscula (16 a 32 px), então logotipos muito detalhados
            ficam borrados. Sem favicon, o sistema usa o logotipo; sem
            logotipo, a letra inicial do nome sobre a cor principal. PNG
            transparente aparece sem fundo: em abas escuras, um ícone escuro
            pode sumir. A mudança aparece para todos após recarregar a página
            (o navegador pode guardar o ícone antigo por um tempo).
          </span>
        </div>

        <h2 style={{ fontSize: 16, margin: "8px 0 12px" }}>Cores</h2>

        <div className="grid2">
          <ColorField
            id="cp"
            label="Cor principal"
            value={p}
            onChange={setP}
          >
            {err.p ? (
              <span className="err">{err.p}</span>
            ) : (
              warn(cp, 4.5) || (
                <span className="hint">Botões, menu e destaques.</span>
              )
            )}
          </ColorField>

          <ColorField
            id="cs"
            label="Cor secundária"
            value={sc}
            onChange={setSc}
          >
            {err.s ? (
              <span className="err">{err.s}</span>
            ) : (
              <span className="hint">
                Segundo destaque: gráficos, bordas ao passar o mouse e
                marcadores.
              </span>
            )}
          </ColorField>
        </div>

        <div
          style={{
            "--primary": isHex(p) ? p : DEF_P,
            "--primary-hover": isHex(p) ? shade(p, -0.25) : DEF_P,
            "--tint": isHex(p) ? tint(p, 0.92) : "#EBF3F0",
            "--secondary": isHex(sc) ? sc : DEF_S,
            "--secondary-tint": isHex(sc) ? tint(sc, 0.9) : "#E4F0EC",
          }}
          className="card"
        >
          <div className="meta" style={{ marginBottom: 8 }}>
            Prévia
          </div>

          <div className="row" style={{ flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary">
              Botão principal
            </button>

            <button type="button" className="btn">
              Botão comum
            </button>

            <span className="chip">Marcador</span>
            <span className="tag">Etiqueta</span>

            <span
              style={{
                width: 90,
                height: 10,
                borderRadius: 5,
                background: "var(--primary)",
              }}
            />

            <span
              style={{
                width: 60,
                height: 10,
                borderRadius: 5,
                background: "var(--secondary)",
              }}
            />
          </div>
        </div>

        <p className="meta">
          As cores de significado (verde de aprovado, vermelho de erro, âmbar
          de atenção e azul de informação) são fixas, para ninguém confundir
          o que cada uma quer dizer.
        </p>

        <div className="row" style={{ marginBottom: 8 }}>
          <Button
            icon={RotateCcw}
            onClick={() => {
              setP(DEF_P);
              setSc(DEF_S);
            }}
          >
            Restaurar cores padrão
          </Button>
        </div>

        <h2 style={{ fontSize: 16, margin: "16px 0 8px" }}>
          Imagem de fundo das telas de entrada
        </h2>

        <p className="meta" style={{ marginTop: 0 }}>
          Aparece no painel colorido (com o texto institucional) do login, do
          cadastro e da recuperação de senha, com uma camada escura por cima
          para o texto continuar legível.
        </p>

        <div
          className="row"
          style={{
            alignItems: "flex-start",
            flexWrap: "wrap",
          }}
        >
          {bgPreview ? (
            <img
              src={bgPreview}
              alt="Fundo"
              style={{
                width: 220,
                height: 124,
                objectFit: "cover",
                borderRadius: 8,
              }}
            />
          ) : (
            <div
              className="iso"
              style={{ width: 220, borderRadius: 8 }}
            >
              <span className="meta">Sem imagem</span>
            </div>
          )}

          <div className="stack" style={{ gap: 8 }}>
            <label className="btn" style={{ cursor: "pointer" }}>
              <Upload size={16} strokeWidth={1.75} />
              {bgPreview ? "Trocar imagem" : "Enviar imagem"}

              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files[0];
                  e.target.value = "";

                  selectImage(f, "bg", setBgFile, setBgPreview);
                }}
              />
            </label>

            {bgPreview && (
              <button
                className="btn btn-soft-red"
                onClick={() =>
                  removeImage("bg", setBg, setBgFile, setBgPreview)
                }
              >
                <Trash2 size={16} strokeWidth={1.75} />
                Remover
              </button>
            )}
          </div>
        </div>

        <div className="profile-banner-admin">
          <h2>Biblioteca de banners de perfil</h2>

          <p className="meta">
            Adicione opções estilizadas para os militares escolherem. O banner
            padrão decorado continua disponível para todos.
          </p>

          <div className="profile-banner-admin-add">
            <Field
              id="profile-banner-name"
              label="Nome da opção"
              value={bannerName}
              maxLength={40}
              onChange={(e) => setBannerName(e.target.value)}
              hint="Visível na galeria de escolha do perfil."
            />

            {bannerPreview && (
              <img
                src={bannerPreview}
                alt="Prévia do novo banner"
                style={{
                  width: "100%",
                  maxWidth: 320,
                  aspectRatio: "16 / 7",
                  objectFit: "cover",
                  borderRadius: 8,
                }}
              />
            )}

            <div className="profile-banner-admin-controls">
              <label className="btn" style={{ cursor: "pointer" }}>
                <Upload size={16} strokeWidth={1.75} />
                {bannerFile ? "Trocar imagem" : "Selecionar imagem"}

                <input
                  ref={bannerFileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files[0];
                    e.target.value = "";

                    selectImage(
                      f,
                      "banner",
                      setBannerFile,
                      setBannerPreview,
                    );
                  }}
                />
              </label>

              <Button
                variant="primary"
                icon={ImagePlus}
                loading={bannerBusy}
                disabled={bannerBusy}
                onClick={addBanner}
              >
                Adicionar banner
              </Button>
            </div>

            <span className="hint">
              {bannerFile
                ? `Selecionado: ${bannerFile.name}`
                : "PNG, JPG, GIF ou WEBP; até 3 MB. Recomendado: imagem horizontal com espaço limpo à esquerda para o nome e sem detalhes importantes à direita, onde fica o avatar."}
            </span>
          </div>

          {profileBanners.length ? (
            <div className="profile-banner-admin-grid">
              {profileBanners.map((banner) => (
                <article
                  className="profile-banner-admin-card"
                  key={banner.id}
                >
                  <img
                    src={banner.imageUrl}
                    alt={`Prévia do banner ${banner.name}`}
                  />

                  <div className="profile-banner-admin-meta">
                    <strong>{banner.name}</strong>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Remover banner ${banner.name}`}
                      disabled={bannerBusy}
                      onClick={() => setBannerToRemove(banner)}
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                      Remover
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="profile-banner-admin-empty">
              Ainda não há banners personalizados. Os militares verão o banner
              padrão decorado até você adicionar opções.
            </div>
          )}

          <ConfirmModal
            open={!!bannerToRemove}
            onClose={() => setBannerToRemove(null)}
            title="Remover banner da biblioteca?"
            confirmLabel="Remover banner"
            tone="danger"
            onConfirm={removeBanner}
          >
            <p>
              Quem escolheu <strong>{bannerToRemove?.name}</strong> voltará ao
              banner padrão. A imagem também é apagada do armazenamento de
              imagens.
            </p>
          </ConfirmModal>
        </div>

        <div
          className="row"
          style={{
            justifyContent: "flex-end",
            marginTop: 16,
          }}
        >
          <Button
            variant="primary"
            icon={Save}
            loading={busy}
            onClick={save}
          >
            Salvar configurações
          </Button>
        </div>
      </section>

      <aside
        className="card note"
        style={{
          display: "flex",
          alignItems: "flex-start",
        }}
      >
        <Info
          size={20}
          strokeWidth={1.75}
          style={{ flexShrink: 0 }}
        />

        <div>
          <strong>Como as cores funcionam</strong>

          <p style={{ margin: "4px 0 0" }}>
            A cor principal e a secundária valem para todo o sistema e para
            quem entrar depois de você salvar. A tipografia e as cores de
            significado continuam padronizadas.
          </p>
        </div>
      </aside>
    </div>
  );
}
