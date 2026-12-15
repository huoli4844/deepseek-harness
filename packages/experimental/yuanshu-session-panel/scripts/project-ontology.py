"""从航宇 RDF/XML 提取可随客户端分发的节点、显式关系和布局；仅读取传入文件。"""
import argparse
import json
import math
import random
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {
    "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "owl": "http://www.w3.org/2002/07/owl#",
    "anno": "http://cwopm.org/annotation#",
    "opm": "https://w3id.org/opm/iso19450#",
}
ABOUT = f"{{{NS['rdf']}}}about"
RESOURCE = f"{{{NS['rdf']}}}resource"
LABELS = {
    "subClassOf": "泛化 / 特化", "type": "类 / 实例",
    "hasPart": "组成", "exhibits": "表征", "hasAgent": "主体",
    "hasInstrument": "手段", "yields": "生成", "consumes": "消耗",
    "affects": "影响", "sequence": "时序", "generate-consume": "生成 / 消耗",
    "effect": "影响", "instrument": "手段",
}


def resource(entry, path):
    target = entry.find(path, NS)
    return target.get(RESOURCE) if target is not None else None


def local(iri):
    return iri.rsplit("#", 1)[-1].rsplit("/", 1)[-1].rsplit("}", 1)[-1]


def read_graph(root):
    """保留业务类及普通实例，将带两个端点的 OPM 链接投影为边。"""
    nodes = {}
    for entry in root.findall("owl:Class", NS) + root.findall("owl:NamedIndividual", NS):
        iri = entry.get(ABOUT)
        if not iri or resource(entry, "opm:hasSource"):
            continue
        kind = entry.findtext("anno:elementType", namespaces=NS)
        if kind not in ("process", "object", "state"):
            kind = {"Process": "process", "State": "state"}.get(local(iri), "object")
        nodes[iri] = (entry.findtext("rdfs:label", local(iri), NS), kind)

    edges = set()
    properties = {
        entry.get(ABOUT): entry.findtext("rdfs:label", namespaces=NS)
        for entry in root.findall("owl:ObjectProperty", NS)
    }

    def connect(source, target, predicate):
        if source in nodes and target in nodes and source != target:
            edges.add((source, target, LABELS.get(predicate, predicate)))

    for entry in root:
        iri = entry.get(ABOUT)
        source = resource(entry, "opm:hasSource")
        target = resource(entry, "opm:hasTarget")
        if source and target:
            connect(source, target, entry.findtext("anno:linkType", "关联", NS))
        if iri not in nodes:
            continue
        for prop in entry:
            connect(iri, prop.get(RESOURCE), local(prop.tag))
        for restriction in entry.findall(".//owl:Restriction", NS):
            predicate = resource(restriction, "owl:onProperty")
            if not predicate:
                continue
            for path in ("owl:someValuesFrom", "owl:allValuesFrom", "owl:hasValue"):
                connect(iri, resource(restriction, path), LABELS.get(local(predicate))
                        or properties.get(predicate) or local(predicate))
    return nodes, sorted(edges)


def layout(count, edges):
    """预先计算固定布局，避免打开弹窗时大量节点实时迭代。"""
    rng = random.Random(61)
    coords = [[rng.uniform(-1, 1), rng.uniform(-1, 1)] for _ in range(count)]
    spacing = 2 / math.sqrt(count)
    pairs = sorted({tuple(sorted((source, target))) for source, target, _ in edges})
    for step in range(55):
        forces = [[-x * 0.06, -y * 0.06] for x, y in coords]
        for i, (x, y) in enumerate(coords):
            for j in range(i):
                dx, dy = x - coords[j][0], y - coords[j][1]
                scale = spacing ** 2 / max(dx * dx + dy * dy, 1e-7)
                forces[i][0] += dx * scale
                forces[i][1] += dy * scale
                forces[j][0] -= dx * scale
                forces[j][1] -= dy * scale
        for source, target in pairs:
            dx = coords[source][0] - coords[target][0]
            dy = coords[source][1] - coords[target][1]
            scale = math.hypot(dx, dy) / spacing
            forces[source][0] -= dx * scale
            forces[source][1] -= dy * scale
            forces[target][0] += dx * scale
            forces[target][1] += dy * scale
        for point, (dx, dy) in zip(coords, forces):
            amount = min(0.11 * (1 - step / 56) / max(math.hypot(dx, dy), 1e-7), 1)
            point[0] += dx * amount
            point[1] += dy * amount
    return [[round(x * 220), round(y * 220)] for x, y in coords]


def project(path):
    """以导出文件为来源，将重复关系合并为一条显示记录。"""
    root = ET.parse(path).getroot()
    title = root.findtext("owl:Ontology/rdfs:label", namespaces=NS)
    nodes, edges = read_graph(root)
    if not title or not nodes:
        raise ValueError("OWL 缺少本体名称或可绘制节点")
    indexes = {iri: i for i, iri in enumerate(nodes)}
    links = [(indexes[source], indexes[target], label) for source, target, label in edges]
    coords = layout(len(nodes), links)
    return {
        "title": title,
        "nodes": [dict(label=label, category=kind, x=x, y=y)
                  for (label, kind), (x, y) in zip(nodes.values(), coords)],
        "edges": [dict(source=source, target=target, label=label) for source, target, label in links],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("owl", type=Path)
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / "src/client/ontology/enterprise-graph.json"
    graph = project(args.owl)
    sections = []
    for key in ("nodes", "edges"):
        records = graph[key]
        rows = [json.dumps(records[start:start + 4], ensure_ascii=False)[1:-1]
                for start in range(0, len(records), 4)]
        sections.append(",\n".join("    " + row for row in rows))
    title = json.dumps(graph["title"], ensure_ascii=False)
    output.write_text(f'{{\n  "title": {title},\n  "nodes": [\n{sections[0]}\n  ],\n'
                      f'  "edges": [\n{sections[1]}\n  ]\n}}\n', encoding="utf-8")
