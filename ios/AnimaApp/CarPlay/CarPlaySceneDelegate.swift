import CarPlay
import UIKit

/* Pantalla de CarPlay: solo lectura y pocas cosas, porque se mira conduciendo.
   Dos pestañas: el panel (cuántos proyectos hay en cada etapa) y la lista de
   proyectos activos, con los vencidos primero. Tocar un proyecto abre su ficha. */
final class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    private var interfaz: CPInterfaceController?

    func templateApplicationScene(_ scene: CPTemplateApplicationScene,
                                  didConnect interfaceController: CPInterfaceController) {
        interfaz = interfaceController
        interfaceController.setRootTemplate(Self.plantillaMensaje("Cargando…"), animated: false, completion: nil)
        Task { await refrescar() }
    }

    func templateApplicationScene(_ scene: CPTemplateApplicationScene,
                                  didDisconnectInterfaceController interfaceController: CPInterfaceController) {
        interfaz = nil
    }

    @MainActor private func refrescar() async {
        do {
            let r = try await ResumenStudio.cargar()
            let pestanas = CPTabBarTemplate(templates: [panel(r), lista(r)])
            interfaz?.setRootTemplate(pestanas, animated: true, completion: nil)
        } catch {
            interfaz?.setRootTemplate(Self.plantillaMensaje(error.localizedDescription), animated: true, completion: nil)
        }
    }

    // MARK: Panel

    private func panel(_ r: ResumenStudio) -> CPListTemplate {
        var filas: [CPListItem] = etapasStudio.compactMap { e in
            let n = r.cantidad(en: e)
            return n == 0 ? nil : CPListItem(text: e, detailText: "\(n)")
        }
        if !r.vencidos.isEmpty {
            let alerta = CPListItem(text: "Entrega vencida", detailText: "\(r.vencidos.count)")
            alerta.setImage(UIImage(systemName: "exclamationmark.triangle.fill"))
            filas.insert(alerta, at: 0)
        }
        if filas.isEmpty { filas = [CPListItem(text: "Sin proyectos", detailText: nil)] }
        let t = CPListTemplate(title: "ANIMA STUDIO", sections: [CPListSection(items: recortar(filas))])
        t.tabTitle = "Panel"
        t.tabImage = UIImage(systemName: "square.grid.2x2")
        return t
    }

    // MARK: Proyectos

    private func lista(_ r: ResumenStudio) -> CPListTemplate {
        // Vencidos primero; el resto conserva el orden por fecha de entrega.
        let orden = r.activos.sorted { ($0.vencido ? 0 : 1) < ($1.vencido ? 0 : 1) }
        let filas: [CPListItem] = orden.map { p in
            var detalle = [p.etapa, "\(p.avance)%"]
            if let f = p.entregaTexto { detalle.append("entrega \(f)") }
            let item = CPListItem(text: p.titulo, detailText: detalle.joined(separator: " · "))
            if p.vencido { item.setImage(UIImage(systemName: "exclamationmark.triangle.fill")) }
            item.handler = { [weak self] _, terminar in
                self?.interfaz?.pushTemplate(Self.ficha(p), animated: true, completion: nil)
                terminar()
            }
            return item
        }
        let vacio = [CPListItem(text: "Sin proyectos activos", detailText: nil)]
        let t = CPListTemplate(title: "Proyectos", sections: [CPListSection(items: recortar(filas.isEmpty ? vacio : filas))])
        t.tabTitle = "Proyectos"
        t.tabImage = UIImage(systemName: "folder")
        return t
    }

    private static func ficha(_ p: ProyectoStudio) -> CPInformationTemplate {
        var items = [CPInformationItem(title: "Etapa", detail: p.etapa),
                     CPInformationItem(title: "Avance", detail: "\(p.avance)%")]
        if !p.cliente.isEmpty { items.insert(CPInformationItem(title: "Cliente", detail: p.cliente), at: 0) }
        if let f = p.entregaTexto {
            items.append(CPInformationItem(title: "Entrega", detail: p.vencido ? "\(f) · vencida" : f))
        }
        return CPInformationTemplate(title: p.titulo, layout: .leading, items: items, actions: [])
    }

    // MARK: Utilidades

    /// CarPlay rechaza listas más largas de lo que permite el vehículo.
    private func recortar(_ filas: [CPListItem]) -> [CPListItem] {
        Array(filas.prefix(CPListTemplate.maximumItemCount))
    }

    private static func plantillaMensaje(_ texto: String) -> CPListTemplate {
        CPListTemplate(title: "ANIMA STUDIO", sections: [CPListSection(items: [CPListItem(text: texto, detailText: nil)])])
    }
}
