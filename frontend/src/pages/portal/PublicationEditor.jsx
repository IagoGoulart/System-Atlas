
import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Upload, Trash2, AlertCircle } from "lucide-react";
import {
  Badge,
  Breadcrumb,
  Button,
  ConfirmModal,
  Field,
  useToast,
} from "../../components/ui/index.js";
import RichEditor from "../../components/RichEditor.jsx";
import AsyncView from "../../components/AsyncView.jsx";
import AccessDenied from "../../components/AccessDenied.jsx";
import { useApi } from "../../hooks/useApi.js";
import { api, uploadImage } from "../../services/api.js";
import { useAuth } from "../../context/AuthContext.jsx";

export default function PublicationEditor() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(
    id ? `/publications/${id}` : null,
  );

  if (!user.permissions.includes("publications.manage"))
    return <AccessDenied />;

  return (
    <AsyncView loading={id && loading} error={error} reload={reload}>
      <Form key={data?.id || "new"} p={data} id={id} />
    </AsyncView>
  );
}

function Form({ p, id }) {
  const nav = useNavigate();
  const toast = useToast();

  const [title, setTitle] = useState(p?.title || "");
  const [summary, setSummary] = useState(p?.summary || "");
  const [important, setImportant] = useState(!!p?.important);
  const [image, setImage] = useState(p?.image || null);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(p?.image || null);
  const [body, setBody] = useState(p?.body || "");
  const [err, setErr] = useState({});
  const [fail, setFail] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);

  // Cria a prévia local imediatamente, sem esperar o Cloudinary.
  useEffect(() => {
    if (!imageFile) return;

    const url = URL.createObjectURL(imageFile);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const pick = (file) => {
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      setFail("A imagem deve ter no máximo 3 MB.");
      return;
    }

    setFail("");
    setImageFile(file);
  };

  const clearImage = () => {
    setImage(null);
    setImageFile(null);
    setPreview(null);
  };

  const save = async () => {
    const e = {};

    if (title.trim().length < 3)
      e.title = "Dê um título à publicação.";

    if (summary.trim().length < 3)
      e.summary = "Escreva um resumo curto.";

    if (!body.replace(/<[^>]*>/g, "").trim() && !body.includes("<img"))
      e.body = "Escreva o texto da publicação.";

    setErr(e);

    if (Object.keys(e).length) return;

    setBusy(true);
    setFail("");

    try {
      // Envia ao Cloudinary somente ao salvar.
      const imageUrl = imageFile
        ? await uploadImage(imageFile)
        : image;

      await api(id ? `/publications/${id}` : "/publications", {
        method: id ? "PUT" : "POST",
        body: {
          title: title.trim(),
          summary: summary.trim(),
          body,
          imageUrl,
          important,
        },
      });

      toast(id ? "Publicação atualizada." : "Publicação criada.");
      nav("/");
    } catch (x) {
      setFail(x.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await api(`/publications/${id}`, { method: "DELETE" });
      toast("Publicação excluída.");
      nav("/");
    } catch (x) {
      toast(x.message, "error");
      setDel(false);
    }
  };

  return (
    <>
      <Breadcrumb
        items={[
          ["Home", "/"],
          [id ? "Editar publicação" : "Nova publicação"],
        ]}
      />

      <h1 style={{ marginBottom: 20 }}>
        {id ? "Editar publicação" : "Nova publicação"}
      </h1>

      <div className="card" style={{ maxWidth: 820 }}>
        {fail && (
          <div className="alert" role="alert">
            <AlertCircle
              size={20}
              strokeWidth={1.75}
              style={{ flexShrink: 0 }}
            />
            {fail}
          </div>
        )}

        <Field
          id="t"
          label="Título"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={err.title}
        />

        <div className="field">
          <label htmlFor="sm">Resumo</label>
          <textarea
            id="sm"
            className="textarea"
            rows="3"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          {err.summary ? (
            <span className="err">{err.summary}</span>
          ) : (
            <span className="hint">
              Aparece no card da Home. Seja breve.
            </span>
          )}
        </div>

        <div className="field">
          <label>Imagem destacada</label>

          {preview && (
            <img
              src={preview}
              alt="Prévia da imagem"
              style={{
                width: "100%",
                maxHeight: 220,
                objectFit: "cover",
                borderRadius: 8,
              }}
            />
          )}

          <div className="row">
            <label className="btn" style={{ cursor: "pointer" }}>
              <Upload size={16} strokeWidth={1.75} />
              {preview ? "Trocar imagem" : "Enviar imagem"}

              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  pick(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>

            {preview && (
              <button
                className="btn btn-soft-red"
                onClick={clearImage}
                type="button"
              >
                Remover
              </button>
            )}
          </div>

          <span className="hint">
            Sem imagem, a Home mostra uma ilustração padrão. Máximo de 3 MB.
          </span>
        </div>

        <label className="chk" style={{ marginBottom: 16 }}>
          <input
            type="checkbox"
            checked={important}
            onChange={(e) => setImportant(e.target.checked)}
          />
          Marcar como importante <Badge tone="amber">Importante</Badge>
        </label>

        <RichEditor
          label="Texto completo"
          value={body}
          onChange={setBody}
        />

        {err.body && <span className="err">{err.body}</span>}

        <div className="row between" style={{ marginTop: 16 }}>
          {id ? (
            <button
              className="btn btn-soft-red"
              onClick={() => setDel(true)}
            >
              <Trash2 size={16} strokeWidth={1.75} />
              Excluir publicação
            </button>
          ) : (
            <span />
          )}

          <div className="row">
            <Link className="btn" to="/">
              Cancelar
            </Link>

            <Button
              variant="primary"
              loading={busy}
              onClick={save}
            >
              {id ? "Salvar alterações" : "Publicar"}
            </Button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={del}
        onClose={() => setDel(false)}
        tone="danger"
        title="Excluir publicação"
        confirmLabel="Excluir publicação"
        onConfirm={remove}
      >
        <p style={{ margin: 0 }}>
          Excluir <strong>{p?.title}</strong>? Ela deixa de aparecer na Home e a
          exclusão fica na auditoria.
        </p>
      </ConfirmModal>
    </>
  );
}
