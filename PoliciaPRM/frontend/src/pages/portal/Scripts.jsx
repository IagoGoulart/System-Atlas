import { useState } from "react";
import { Link } from "react-router-dom";
import { Terminal, SearchX, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Empty,
  PageHeader,
  SearchInput,
  Select,
  Tabs,
} from "../../components/ui/index.js";
import AsyncView from "../../components/AsyncView.jsx";
import { useApi, useDebounced } from "../../hooks/useApi.js";
import { useAuth } from "../../context/AuthContext.jsx";
export default function Scripts() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const [lessonSel, setLessonSel] = useState("");
  const [tab, setTab] = useState("Todos");
  const { data: lessons } = useApi("/lessons");
  const lid = (lessons || []).find((l) => l.name === lessonSel)?.id;
  const { data, loading, error, reload } = useApi(
    `/scripts?x=1${dq ? "&q=" + encodeURIComponent(dq) : ""}${lid ? "&lesson=" + lid : ""}`,
  );
  const mine = new Set(
    (lessons || [])
      .filter(
        (l) =>
          user.isSuper ||
          !l.divisions.length ||
          l.divisions.some((d) => (user.divisionIds || []).includes(d.id)),
      )
      .map((l) => l.id),
  ); // aulas da(s) minha(s) divisão(ões)
  const tabs = [
    ["Todos", () => true],
    ["Posso ministrar", (s) => mine.has(s.lessonId)],
  ];
  const all = data || [];
  const list = all.filter(tabs.find((t) => t[0] === tab)[1]);
  return (
    <>
      <PageHeader
        title="Avaliação"
        desc="Avaliações das aulas. Cada avaliação pertence a uma aula."
        actions={
          user.permissions.includes("scripts.manage") && (
            <Link className="btn btn-primary" to="/scripts/novo">
              <Plus size={16} strokeWidth={1.75} />
              Criar avaliação
            </Link>
          )
        }
      />
      <div className="toolbar">
        <SearchInput value={q} onChange={setQ} placeholder="Buscar avaliação" />
        <Select
          label="Filtrar por aula"
          placeholder="Todas as aulas"
          options={(lessons || []).map((l) => l.name)}
          value={lessonSel}
          onChange={setLessonSel}
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={tabs.map(([t, f]) => ({
          id: t,
          label: t,
          count: all.filter(f).length,
        }))}
      />
      <AsyncView loading={loading} error={error} reload={reload}>
        {list.length ? (
          <div className="card flush">
            {list.map((s) => (
              <div className="list-item" key={s.id}>
                {s.image ? (
                  <img className="thumb" src={s.image} alt="" />
                ) : (
                  <span className="ic">
                    <Terminal size={20} strokeWidth={1.75} />
                  </span>
                )}
                <div className="grow">
                  <strong>{s.title}</strong>
                </div>
                <Badge tone="blue">{s.lesson || "Sem aula"}</Badge>
                <Link className="btn" to={`/scripts/${s.id}`}>
                  Abrir
                </Link>
              </div>
            ))}
          </div>
        ) : dq || lessonSel || tab !== "Todos" ? (
          <Empty
            icon={SearchX}
            title="Nenhuma avaliação encontrada"
            text="Ajuste a busca ou o filtro de aula."
            action={
              <Button
                onClick={() => {
                  setQ("");
                  setLessonSel("");
                  setTab("Todos");
                }}
              >
                Limpar filtros
              </Button>
            }
          />
        ) : (
          <Empty
            icon={Terminal}
            title="Nenhuma avaliação ainda"
            text="As avaliações criadas aparecerão aqui."
          />
        )}
      </AsyncView>
    </>
  );
}
