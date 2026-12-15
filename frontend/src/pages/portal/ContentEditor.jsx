
import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { AlertCircle, Upload } from "lucide-react";
import {
  Breadcrumb,
  Button,
  Field,
  Select,
  useToast,
} from "../../components/ui/index.js";
import RichEditor from "../../components/RichEditor.jsx";
import AsyncView from "../../components/AsyncView.jsx";
import AccessDenied from "../../components/AccessDenied.jsx";
import { useApi } from "../../hooks/useApi.js";
import { api, uploadImage } from "../../services/api.js";
import { useAuth } from "../../context/AuthContext.jsx";

// Criar/editar documento ou script (path = 'documents' | 'scripts').
export default function ContentEditor({ path }) {
  const { id } = useParams();
  const { user } = useAuth();

  const {
    data,
    loading,
    error,
    reload,
  } = useApi(id ? `/${path}/${id}` : null);

  const { data: lessons } = useApi("/lessons");

  if (
    !user.permissions.includes(
      path === "documents" ? "documents.manage" : "scripts.manage",
    )
  ) {
    return <AccessDenied />;
  }

  return (
    <AsyncView loading={id && loading} error={error} reload={reload}>
      <Form
        key={data?.id || "new"}
        d={data}
        id={id}
        path={path}
        lessons={lessons || []}
      />
    </AsyncView>
  );
}

function Form({ d, id, path, lessons }) {
  const doc = path === "documents";
  const base = doc ? "/documentos" : "/scripts";

  const nav = useNavigate();
  const toast = useToast();

  const [title, setTitle] = useState(d?.title || "");
  const [pick, setPick] = useState((doc ? d?.category : d?.lesson) || "");
  const [body, setBody] = useState(d?.body || "");

  const [image, setImage] = useState(d?.image || null);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(d?.image || null);

  const [err, setErr] = useState({});
  const [fail, setFail] = useState("");
  const [busy, setBusy] = useState(false);

  // Libera a URL temporária da imagem ao trocar ou desmontar o componente.
  useEffect(() => {
    return () => {
      if (imagePreview?.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Seleciona a imagem e mostra a prévia imediatamente.
  const up = (f) => {
    if (!f) return;

    if (!f.type.startsWith("image/")) {
      setFail("Selecione um arquivo de imagem válido.");
      return;
    }

    if (f.size > 3 * 1024 * 1024) {
      setFail("A imagem deve ter no máximo 3 MB.");
      return;
    }

    const previewUrl = URL.createObjectURL(f);

    setImageFile(f);
    setImagePreview(previewUrl);
    setFail("");
  };

  // Remove a imagem selecionada ou já salva.
  const removeImage = () => {
    setImage(null);
    setImageFile(null);
    setImagePreview(null);
    setFail("");
  };

  const save = async () => {
    const e = {};

    if (title.trim().length < 3) {
      e.title = doc
        ? "Dê um título ao documento."
        : "Dê um título ao script.";
    }

    if (!pick) {
      e.pick = doc
        ? "Escolha uma categoria."
        : "Escolha a aula do script.";
    }

    if (!body.replace(/<[^>]*>/g, "").trim() && !body.includes("<img")) {
      e.body = "Escreva o conteúdo.";
    }

    setErr(e);

    if (Object.keys(e).length) return;

    setBusy(true);
    setFail("");

    try {
      // O upload só acontece quando o usuário salva.
      const imageUrl = imageFile
        ? await uploadImage(imageFile)
        : image;

      await api(id ? `/${path}/${id}` : `/${path}`, {
        method: id ? "PUT" : "POST",
        body: {
          title: title.trim(),
          ...(doc
            ? { category: pick }
            : {
                lessonId: lessons.find((l) => l.name === pick)?.id,
              }),
          body,
          imageUrl,
        },
      });

      toast(doc ? "Documento salvo." : "Script salvo.");
      nav(base);
    } catch (x) {
      setFail(x.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Breadcrumb
        items={[
          [doc ? "Documentos" : "Scripts", base],
          [id ? "Editar" : doc ? "Novo documento" : "Novo script"],
        ]}
      />

      <h1 style={{ marginBottom: 20 }}>
        {id ? "Editar" : "Criar"} {doc ? "documento" : "script"}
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

        <Select
          id="c"
          label={doc ? "Categoria" : "Aula"}
          placeholder="Selecione"
          options={
            doc
              ? ["Institucional", "Conduta", "Orientações"]
              : lessons.map((l) => l.name)
          }
          value={pick}
          onChange={setPick}
          error={err.pick}
        />

        {!doc && !lessons.length && (
          <p className="meta" style={{ marginTop: -8 }}>
            Nenhuma aula cadastrada ainda. A administração cria as aulas em
            Dashboard, Aulas.
          </p>
        )}

        <div className="field">
          <label>Imagem de capa (opcional)</label>

          <div className="row">
            {imagePreview && (
              <img
                className="thumb"
                src={imagePreview}
                alt="Prévia da capa"
                style={{
                  width: 72,
                  height: 72,
                  objectFit: "cover",
                  borderRadius: 8,
                }}
              />
            )}

            <label className="btn" style={{ cursor: "pointer" }}>
              <Upload size={16} strokeWidth={1.75} />

              {imagePreview ? "Trocar imagem" : "Enviar imagem"}

              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files[0];
                  e.target.value = "";
                  up(f);
                }}
              />
            </label>

            {imagePreview && (
              <button
                type="button"
                className="btn btn-soft-red"
                onClick={removeImage}
              >
                Remover
              </button>
            )}
          </div>

          <span className="hint">
            Aparece ao lado do título na lista, no lugar do ícone. Máximo de 3
            MB.
          </span>
        </div>

        <RichEditor
          label={doc ? "Conteúdo" : "Texto do script"}
          value={body}
          onChange={setBody}
        />

        {err.body && <span className="err">{err.body}</span>}

        <div
          className="row"
          style={{ justifyContent: "flex-end", marginTop: 16 }}
        >
          <Link className="btn" to={base}>
            Cancelar
          </Link>

          <Button variant="primary" loading={busy} onClick={save}>
            {doc ? "Salvar documento" : "Salvar script"}
          </Button>
        </div>
      </div>
    </>
  );
}
