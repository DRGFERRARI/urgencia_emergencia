"""Atualiza apenas os dados públicos embutidos no HTML.

Uso: python3 tools/gerar_cid10.py PASTA_DAS_FONTES [--check]
Requer Python 3.10+ com pdfplumber 0.11.9 e openpyxl 3.1.5. Os arquivos brutos ficam fora do
site. A edição e o resumo SHA-256 de cada insumo são fixos. Uma edição
diferente exige revisão da conciliação, dos rótulos, do histórico e dos testes.
"""

import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

import pdfplumber
from openpyxl import load_workbook

# Fontes, datas, direitos e critérios de conciliação em REVISAO.md.
FONTES = {
    "CID10CSV.zip": "84f23809275575f751255048064bbb244b0de33fd5987ab98df0f98e5f5d2c95",
    "TabelaUnificada_202612_v2612301454.zip": "fe4653defbb1abf2d4cc9a94c3662cef11609f343648eaa610c8c1bbc177eec3",
    "icd102019enMeta.zip": "a9fa787fa79076e199e46ca645bbc076449853e93e62cd3b2050b96dc96bbc1d",
    "atualizacoes-oficiais.pdf": "db0270838050c2cf3d19514a38567bae8ab05d48f97f61a85305a0589bb5b450",
    "PREVISAO_TABELA_CID10.xlsx": "b1a0d13008ce6ad6b9ef73434d2e6c2a7169c949220416874ad2329c9a0b2a8f",
    "CID10-v2019-lista-codigos.xlsx": "c0fb6493bbf9aeac278851a12769b9c2f028f8c711bbac4e6b6710a85667ae91",
}

# Edição brasileira para aplicações. Só estes dez identificadores do arquivo
# internacional ficam de fora. Exibi-los para consulta, nunca como código
# nacional, sem tradução livre e sem bloquear os pais B18.0 e B18.1.
SO_REFERENCIA = {"B1800", "B1809", "B1810", "B1819", "D024", "S897", "Y557", "Z227", "Z917", "Z994"}
# Atualizações pontuais do CC BR-FIC complementares ao anexo MS. Não adotar
# nomes provisórios de uso emergencial ou a equivalência conflitante de Z91.7.
DESCRICOES = {
    "A081", "A150", "A22", "A32", "A798", "B007", "B008", "B190", "B199",
    "B211", "B212", "C77", "C85", "C88", "C882", "C90", "C901", "C910",
    "C911", "C913", "C920", "C921", "C922", "C924", "C940", "C944", "C960",
    "E10", "E11", "I34", "I35", "I83", "I85", "I982", "K439", "N18",
    "O43", "O987", "P354", "P76", "P78", "T602", "T828", "U049", "U08",
    "U089", "Z03", "Z227", "Z450", "Z513", "Z740", "Z950", "Z994",
}


def ler_ccbr(tabela, lista):
    livro = load_workbook(tabela, read_only=True, data_only=True)
    planilha = livro.active
    cab = next(planilha.values)
    exigir(cab[6:8] == ("co_categ_subcateg_sp", "st_registro_ativo"), "Layout CC BR-FIC")
    codigos = {}
    # A última linha é o total, não um identificador.
    exigir(planilha.max_row == 14448, "Conferir quantidade da tabela brasileira")
    for linha in planilha.iter_rows(min_row=2, max_row=14447, values_only=True):
        codigo, _, pai, nome, cruz, asterisco, k, situacao, *_ = linha
        exigir(codigo.replace(".", "") == k and k not in codigos, codigo)
        exigir(situacao in {"S", "N"} and (cruz, asterisco) in {("-", "-"), ("+", "-"), ("-", "*")}, k)
        # Alguns caracteres da planilha estão em CP1252 interpretado como GBK.
        # Desfazer somente essa conversão. A grafia do título é da própria fonte.
        nome = re.sub(r"[\u4e00-\u9fff]", lambda m: m[0].encode("gbk").decode("cp1252"), nome)
        codigos[k] = (nome.strip(), (cruz + asterisco).replace("-", ""), situacao)
    livro.close()
    exigir(len(codigos) == 14446 and sum(v[2] == "N" for v in codigos.values()) == 82, "Situações CC BR-FIC")
    livro = load_workbook(lista, read_only=True, data_only=True)
    atualizacoes = {}
    for codigo, nome, *_ in livro["ALTERAÇÃO DESCRIÇÃO"].iter_rows(min_row=4, values_only=True):
        if codigo and (k := codigo.strip().replace(".", "")) in DESCRICOES:
            exigir(k not in atualizacoes, "Rótulo duplicado " + k)
            atualizacoes[k] = nome.strip()
    livro.close()
    exigir(atualizacoes.keys() == DESCRICOES, "Conferir o complemento de descrições")
    return codigos, atualizacoes


def exigir(condicao, mensagem):
    if not condicao:
        raise ValueError(mensagem)


def ler_fontes(pasta):
    dados = []
    for nome, digest in FONTES.items():
        bruto = (pasta / nome).read_bytes()
        exigir(hashlib.sha256(bruto).hexdigest() == digest, f"Conferir versão de {nome}")
        dados.append(io.BytesIO(bruto))
    return dados


def ler_ms(arquivo):
    # O anexo está no acervo do SIM. Não aplicar a lista de exclusões de
    # mortalidade a diagnósticos de atendimento (em especial o capítulo Z).
    # Usar somente a seção de descrições das páginas 17 a 24.
    nomes = {}
    ultimo = None
    with pdfplumber.open(arquivo) as pdf:
        exigir(len(pdf.pages) == 24, "Anexo do Ministério da Saúde")
        for pagina in pdf.pages[16:]:
            texto = pagina.extract_text()
            if pagina.page_number == 17:
                texto = texto.split("Atualização na descrição de códigos na CID-10")[1]
            for linha in texto.splitlines():
                if not linha or linha.startswith("Página "):
                    continue
                m = re.fullmatch(r"([A-Z]\d\d(?:\.\d)?)[ *+†]*[-–] *(.+)", linha)
                if m:
                    ultimo = m[1].replace(".", "")
                    exigir(ultimo not in nomes, f"Duplicidade no anexo {ultimo}")
                    nomes[ultimo] = m[2]
                else:
                    exigir(ultimo and not re.match(r"^[A-Z]\d\d", linha), linha)
                    nomes[ultimo] += " " + linha
    exigir(len(nomes) == 344 and nomes["U071"] == "COVID-19, vírus identificado", "Falha na leitura do anexo")
    return nomes


def gerar(pasta):
    arquivo, tabela, meta, anexo, nacional, lista = ler_fontes(pasta)
    ccbr, complemento = ler_ccbr(nacional, lista)
    with ZipFile(arquivo) as z:
        def linhas(nome):
            conteudo = z.read("CID-10-" + nome + ".CSV").decode("cp1252")
            return list(csv.reader(io.StringIO(conteudo), delimiter=";"))[1:]

        capitulos = [[x[1], x[2], x[3].split(" - ", 1)[1]] for x in linhas("CAPITULOS")]
        grupos = [x[:3] for x in linhas("GRUPOS")]
        categorias = linhas("CATEGORIAS")
        subcategorias = linhas("SUBCATEGORIAS")
    exigir([len(x) for x in [capitulos, grupos, categorias, subcategorias]] == [22, 275, 2045, 12451], "Contagem do DATASUS")
    # Conservar os níveis sobrepostos de grupos e subgrupos do DATASUS.
    # Alargar os intervalos abaixo conforme os grupos da edição OMS de 2019.
    for grupo in grupos:
        if grupo[0] in ("B95", "G10", "K55"):
            grupo[1] = {"B95": "B98", "G10": "G14", "K55": "K64"}[grupo[0]]
        if grupo[0] == "U04":
            grupo[:] = ["U00", "U49", "Designações provisórias e uso emergencial"]
        if grupo[0] == "U80":
            grupo[2] = "Resistência a antimicrobianos e antineoplásicos"
    capitulos[-1][0] = "U00"
    grupos.insert(next(i for i, grupo in enumerate(grupos) if grupo[0] == "O94"),
                  ["O93", "O93", "Morte materna no período materno-puerperal"])
    grupos.insert(-1, ["U92", "U92", "Códigos complementares do Ministério da Saúde"])
    base = {x[0]: (x[2], x[1], "", x[4]) for x in categorias}
    base.update({x[0]: (x[4], x[1], x[2], x[6]) for x in subcategorias})
    with ZipFile(tabela) as z:
        tabela_bruta = z.read("tb_cid.txt").decode("cp1252").splitlines()
        exigir(all(len(x) == 111 for x in tabela_bruta), "Layout do SIGTAP")
        sigtap = {x[:4].strip(): x[4:104].rstrip() for x in tabela_bruta}
    with ZipFile(meta) as z:
        linhas_oms = z.read("icd102019syst_codes.txt").decode("cp1252").splitlines()
        oms = {v[7]: v for v in (x.split(";") for x in linhas_oms)}
    exigir(len(sigtap) == 14246 and len(oms) == 12221, "Contagem do SIGTAP ou da OMS")
    ms = ler_ms(anexo)
    exigir(oms.keys() - ccbr.keys() == SO_REFERENCIA, "Conferir códigos fora do arquivo brasileiro")
    exigir((base.keys() | sigtap.keys() | ms.keys()) <= ccbr.keys(), "Faltam códigos nacionais")
    chaves = ccbr.keys() | oms.keys()
    registros = []
    for k in sorted(chaves):
        original, marca, sexo, ref = base.get(k, ("", "", "", ""))
        brasil, simbolo, situacao = ccbr.get(k, ("", "", ""))
        # Os títulos completos da edição em português evitam abreviações
        # da planilha. A precedência é explícita e a origem vai junto do nome.
        if k in ms:
            titulo, origem = ms[k], "M"
        elif k in complemento:
            titulo, origem = complemento[k], "A"
        elif original and k != "X599":  # o CSV de 2008 contém "tr|aumatismo"
            titulo, origem = original, "D"
        elif brasil:
            titulo, origem = brasil, "B"
        else:
            titulo, origem = oms[k][8], "O"
        # T = presença no SIGTAP, não autorização. ! = inativo. E = extra
        # de consulta. L = local da causa externa. N = entrada nacional
        # ausente nos metadados internacionais e sem atualização no anexo.
        flags = origem + ("T" if k in sigtap else "")
        if situacao == "N":
            flags += "!"
        elif k in SO_REFERENCIA:
            flags += "E"
        elif k not in oms and k not in ms:
            local = len(k) == 4 and k[0] in "WXY" and k[:3] in oms and oms[k[:3]][1] == "T"
            flags += "L" if local or re.fullmatch("X59[1-8]", k) else "N"
        # Conservar o alerta mais restritivo nas divergências de marcação.
        if simbolo == "*" or (k in oms and "*" in oms[k][5]):
            marca = "*"
        elif simbolo == "+" and not marca:
            marca = "+"
        flags += marca + sexo.lower()
        antigo = original if origem in {"A", "M"} and original.casefold() != titulo.casefold() else ""
        registro = [k, titulo.strip(), flags, ref.strip(), antigo]
        while not registro[-1]:
            registro.pop()
        exigir(re.fullmatch("[A-Z][0-9]{2,4}", k) and titulo.strip(), k)
        exigir(len(k) == 3 or k[:-1] in chaves, k)
        exigir(sum(inicio <= k[:3] <= fim for inicio, fim, _ in capitulos) == 1, k)
        exigir(any(inicio <= k[:3] <= fim for inicio, fim, _ in grupos), k)
        exigir(not re.search(r"[|\x00-\x1f\ufffd\u4e00-\u9fff]", titulo), k)
        registros.append(registro)
    exigir(len(registros) == 14456, "Verificar cobertura")
    return dict(capitulos=capitulos, grupos=grupos, registros=registros)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pasta", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    dados = gerar(args.pasta)
    def rotulo(x):
        return json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e")
    bruto = "{\n" + ",\n".join(rotulo(k) + ":[\n" + ",\n".join(map(rotulo, v)) + "\n]" for k, v in dados.items()) + "\n}"
    html = Path(__file__).resolve().parents[1] / "index.html"
    antes = html.read_text(encoding="utf-8")
    marcador = '<script type="application/json" id="dadosCid10">'
    exigir(antes.count(marcador) == 1, "Bloco de dados ausente ou repetido")
    inicio, resto = antes.split(marcador)
    _, fim = resto.split("</script>", 1)
    depois = inicio + marcador + "\n" + bruto + "\n</script>" + fim
    if args.check:
        exigir(antes == depois, "O dicionário embutido não corresponde às fontes")
    elif antes != depois:
        html.write_text(depois, encoding="utf-8")
    print("OK", len(dados["registros"]), "registros", hashlib.sha256(bruto.encode()).hexdigest())


if __name__ == "__main__":
    main()
