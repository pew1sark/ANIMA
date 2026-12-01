import Foundation

/* Proyectos de ANIMA STUDIO (tabla `projects`, la del Taller). Solo lectura:
   el JWT de la persona hace que RLS (`owns_alma`) devuelva solo los suyos.
   Lo comparten CarPlay y Siri, así los dos dicen lo mismo. */

/// Las etapas del Taller, en orden. Espejo de `FLOW` en assets/js/anima.js.
let etapasStudio = ["Cotizando", "Aprobado", "En producción", "Revisión", "Entregado", "Cerrado"]

struct ProyectoStudio: Decodable, Identifiable {
    let id: String
    let titulo: String
    let cliente: String
    let estado: String
    let avance: Int
    let entrega: Date?

    private enum K: String, CodingKey { case id, title, client, status, pct, due_at }

    /// Tolerante: una columna nula o rara no debe tumbar la lista entera.
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? UUID().uuidString
        titulo = (try? c.decode(String.self, forKey: .title)) ?? "Sin título"
        cliente = (try? c.decode(String.self, forKey: .client)) ?? ""
        estado = (try? c.decode(String.self, forKey: .status)) ?? ""
        avance = Int((try? c.decode(Double.self, forKey: .pct)) ?? 0)
        entrega = (try? c.decode(String.self, forKey: .due_at)).flatMap { Self.fecha.date(from: $0) }
    }

    private static let fecha: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    /// Misma regla que `flowOf()` en la web: los estados viejos caen en una etapa.
    var etapa: String {
        if etapasStudio.contains(estado) { return estado }
        switch estado {
        case "En curso": return "En producción"
        case "Terminado": return "Cerrado"
        default: return "Cotizando"          // incluye «Planificado»
        }
    }

    var terminado: Bool { etapa == "Entregado" || etapa == "Cerrado" }
    var vencido: Bool { !terminado && (entrega.map { $0 < Calendar.current.startOfDay(for: Date()) } ?? false) }

    var entregaTexto: String? {
        entrega.map { $0.formatted(.dateTime.day().month(.abbreviated).locale(Locale(identifier: "es_CL"))) }
    }
}

struct ResumenStudio {
    let proyectos: [ProyectoStudio]

    /// Lo que importa al volante: lo que está vivo. Entregado y Cerrado no piden nada.
    var activos: [ProyectoStudio] { proyectos.filter { !$0.terminado } }
    var vencidos: [ProyectoStudio] { activos.filter { $0.vencido } }

    func cantidad(en etapa: String) -> Int { proyectos.filter { $0.etapa == etapa }.count }

    /// Para Siri: corto, hablado, sin símbolos.
    var voz: String {
        if proyectos.isEmpty { return "No tienes proyectos en ANIMA Studio." }
        var partes = ["Tienes \(activos.count) proyectos activos."]
        for e in etapasStudio.prefix(4) where cantidad(en: e) > 0 {
            partes.append("\(cantidad(en: e)) en \(e.lowercased()).")
        }
        if !vencidos.isEmpty {
            let nombres = vencidos.prefix(3).map(\.titulo).joined(separator: ", ")
            partes.append("\(vencidos.count) con entrega vencida: \(nombres).")
        }
        return partes.joined(separator: " ")
    }

    static func cargar() async throws -> ResumenStudio {
        ResumenStudio(proyectos: try await ClienteAnima.proyectosStudio())
    }
}

extension ClienteAnima {
    static func proyectosStudio() async throws -> [ProyectoStudio] {
        let s = try await sesionVigente()
        // Sin la papelera (deleted_at) y con lo más urgente primero.
        let ruta = "rest/v1/projects?select=id,title,client,status,pct,due_at"
            + "&deleted_at=is.null&order=due_at.asc.nullslast&limit=100"
        let d = try await pedir(ruta, token: s.accessToken)
        return try JSONDecoder().decode([ProyectoStudio].self, from: d)
    }
}
