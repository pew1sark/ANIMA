import AppIntents

/* «Oye Siri, estado de mis proyectos en ANIMA»: funciona también en CarPlay y
   no necesita el permiso de Apple que sí exige la pantalla de CarPlay. */
struct EstadoProyectosIntent: AppIntent {
    static var title: LocalizedStringResource = "Estado de proyectos"
    static var description = IntentDescription("Lee el estado de tus proyectos de ANIMA STUDIO.")
    static var openAppWhenRun = false

    func perform() async throws -> some IntentResult & ProvidesDialog {
        do {
            let r = try await ResumenStudio.cargar()
            return .result(dialog: IntentDialog(stringLiteral: r.voz))
        } catch {
            return .result(dialog: IntentDialog(stringLiteral: error.localizedDescription))
        }
    }
}

struct AtajosAnima: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: EstadoProyectosIntent(),
            phrases: ["Estado de mis proyectos en \(.applicationName)",
                      "Cómo van mis proyectos en \(.applicationName)",
                      "Resumen de \(.applicationName)"],
            shortTitle: "Estado de proyectos",
            systemImageName: "square.stack")
    }
}
