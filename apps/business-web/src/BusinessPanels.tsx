import React from "react";
import {Plus,Store,ChevronRight} from "lucide-react";
import {statusText,type Dashboard,type Shop} from "../../../packages/domain";
import {ExposureStats} from "./SharingPanel";

export function BusinessPanels({page,data,onEdit,imageUrl}:{page:string;data:Dashboard|null;onEdit:(shop:Shop|null)=>void;imageUrl?:(shop:Shop)=>string}) {
return <>
              {page === "overview" && (
                <>
                  <ExposureStats data={data}/>
                  <section className="panel">
                    <div className="panel-heading">
                      <div>
                        <h2>일별 활동</h2>
                        <p>학습 노출과 가게 정보 조회</p>
                      </div>
                      <span className="pill">최근 30일</span>
                    </div>
                    <Chart daily={data?.daily || []} />
                    <p className="chart-note">
                      통계 공유에 동의한 사용자의 활동만 반영됩니다. 실제
                      방문이나 매출을 뜻하지 않습니다.
                    </p>
                  </section>
                </>
              )}
              {(page === "overview" || page === "shops") && (
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>
                        등록한 가게{" "}
                        <span className="count">{data?.shops.length || 0}</span>
                      </h2>

                    </div>
                    <button
                      className="primary icon-label"
                      onClick={() => onEdit(null)}
                    >
                      <Plus size={18} />
                      가게 등록
                    </button>
                  </div>
                  {!data?.shops.length ? (
                    <div className="empty">
                      <div className="empty-icon">
                        <Store size={32} />
                      </div>
                      <h3>등록한 가게가 없습니다</h3>
                      <p>
                        간판 사진과 가게 소개를 등록하면 심사를 신청할 수
                        있어요.
                      </p>
                      <button
                        className="secondary"
                        onClick={() => onEdit(null)}
                      >
                        가게 정보 작성하기
                      </button>
                    </div>
                  ) : (
                    <div className="shop-list">
                      {data.shops.map((shop) => (
                        <button
                          key={shop.id}
                          className="shop-row"
                          onClick={() => onEdit(shop)}
                        >
                          <div className="shop-image">
                            {shop.photo_id ? (
                              <img alt={shop.name + " 간판"} src={imageUrl ? imageUrl(shop) : "/api/v1/media/" + shop.photo_id} />
                            ) : (
                              <Store size={25} />
                            )}
                          </div>
                          <div className="shop-name">
                            <strong>{shop.name}</strong>
                            <small>
                              {shop.city} · {shop.address}
                            </small>
                          </div>
                          <span className={"badge " + shop.status}>
                            {statusText[shop.status] || shop.status}
                          </span>
                          <span className="row-action">
                            정보 관리 <ChevronRight size={17} />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

</>;
}
function Chart({ daily }: { daily: { date: string; count: number }[] }) {
  const counts = daily.map(item => item.count);
  const max = Math.max(4, ...counts);
  if (counts.every(count => count === 0)) return <div className="chart-empty">아직 집계된 활동이 없습니다.</div>;
  return (
    <div
      className="chart"
      aria-label={"최근 30일 활동 " + counts.reduce((a, b) => a + b, 0) + "회"}
    >
      <div className="chart-grid">
        <span>{max}</span>
        <span>{Math.round(max / 2)}</span>
        <span>0</span>
      </div>
      <svg
        viewBox="0 0 900 170"
        role="img"
        aria-label="일별 활동 그래프"
        preserveAspectRatio="none"
      >
        <path
          d="M0 10H900 M0 85H900 M0 160H900"
          stroke="var(--border)"
          strokeDasharray="4 5"
        />
        {counts.map((v, i) => (
          <rect
            key={i}
            x={i * 30 + 6}
            y={160 - (v / max) * 150}
            width="15"
            height={Math.max(2, (v / max) * 150)}
            rx="4"
            fill={v ? "var(--accent)" : "var(--border)"}
          />
        ))}
      </svg>
      <div className="chart-dates">
        <span>{daily[0]?.date?.slice(5).replace("-", ". ")}</span>
        <span>오늘</span>
      </div>
    </div>
  );
}
