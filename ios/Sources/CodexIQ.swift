import SwiftUI
import Foundation

struct Repo: Decodable, Identifiable { let id, name, status: String }
struct Repos: Decodable { let repos: [Repo] }
struct Source: Decodable, Identifiable { let id, path: String }
struct Edge: Decodable, Identifiable { let id, from, to: String }
struct MapData: Decodable { let nodes: [Source]; let edges: [Edge] }
struct Graph: Decodable { let graph: MapData }
struct FileBody: Decodable { let content: String? }
struct Detail: Decodable { let file: FileBody }
struct Citation: Decodable, Hashable { let path: String; let startLine: Int }
struct Message: Decodable { let content: String; let citations: [Citation] }
struct Answer: Decodable { let chatId: String; let assistantMessage: Message }

struct Client {
    let base: URL
    let password: String

    func request<T: Decodable>(_ path: String, query: [URLQueryItem] = [],
                               body: [String:String]? = nil) async throws -> T {
        var url = base.appending(path: "api/repos").appending(path: path)
        if !query.isEmpty { url.append(queryItems: query) }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)
        let token = Data(("developer:" + password).utf8).base64EncodedString()
        req.setValue("Basic " + token, forHTTPHeaderField: "Authorization")
        if let body {
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(body)
        }
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode)
        else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

@main
struct CodexIQApp: App {
    var body: some Scene { WindowGroup { LibraryView() } }
}

struct LibraryView: View {
    @State private var host = ""
    @State private var password = ""
    @State private var client: Client?
    @State private var repos: [Repo] = []
    @State private var error = ""
    @State private var loading = false

    var body: some View {
        NavigationStack {
            List {
                if let client {
                    ForEach(repos) { repo in
                        NavigationLink {
                            Explorer(client: client, repo: repo)
                        } label: {
                            LabeledContent(repo.name, value: repo.status)
                        }.disabled(repo.status != "ready")
                    }
                    if repos.isEmpty { Text("Import a public repository on the web first.") }
                    Button("Disconnect") { self.client = nil; repos = []; password = ""; error = "" }
                } else {
                    Section("Private server") {
                        TextField("https://your-host", text: $host)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                        SecureField("Developer password", text: $password)
                        Button("Connect") { Task { await connect() } }
                            .disabled(loading || password.isEmpty)
                    }
                }
                if loading { ProgressView() }
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
            }.navigationTitle("CodexIQ").refreshable { if client != nil { await connect() } }
        }
    }

    @MainActor func connect() async {
        guard !loading, let url = URL(string: host), url.scheme == "https", url.host != nil,
              url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
              url.path.isEmpty || url.path == "/" else { error = "Enter an HTTPS origin."; return }
        loading = true; error = ""
        defer { loading = false }
        do {
            let api = Client(base: url, password: password)
            let result: Repos = try await api.request("")
            repos = result.repos; client = api
        } catch { self.error = "Check the server address and password." }
    }
}

struct Explorer: View {
    let client: Client
    let repo: Repo
    @State private var map: MapData?
    @State private var query = ""
    @State private var question = ""
    @State private var answer: Answer?
    @State private var error = ""
    @State private var waiting = false

    var body: some View {
        List {
            Section("Ask about the code") {
                TextField("Where is the router defined?", text: $question, axis: .vertical)
                Button(waiting ? "Searching…" : "Ask") { Task { await ask() } }
                    .disabled(waiting || question.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                if let message = answer?.assistantMessage {
                    Text(message.content).textSelection(.enabled)
                    ForEach(message.citations, id: \.self) { cite in
                        NavigationLink(cite.path + " · L" + String(cite.startLine)) {
                            Reader(client: client, repo: repo, path: cite.path, line: cite.startLine)
                        }
                    }
                }
            }
            if !error.isEmpty { Text(error).foregroundStyle(.red) }
            if let map {
                Section("Indexed files") {
                    ForEach(map.nodes.filter { query.isEmpty || $0.path.localizedCaseInsensitiveContains(query) }) { file in
                        NavigationLink(file.path) {
                            Reader(client: client, repo: repo, path: file.path, edges: map.edges)
                        }
                    }
                }
            } else if error.isEmpty { ProgressView() }
        }.navigationTitle(repo.name).searchable(text: $query)
        .task {
            do {
                let result: Graph = try await client.request(repo.id + "/graph", query: [.init(name:"isolated",value:"1")])
                map = result.graph
            } catch { self.error = "Cannot load file map." }
        }
    }

    @MainActor func ask() async {
        waiting = true; error = ""
        defer { waiting = false }
        var body = ["message": question]
        body["chatId"] = answer?.chatId
        do {
            answer = try await client.request(repo.id + "/chat", body: body)
            question = ""
        } catch { self.error = "Question failed. Try again." }
    }
}

struct Reader: View {
    let client: Client
    let repo: Repo
    let path: String
    var line = 1
    var edges: [Edge] = []
    @State private var lines: [String] = []
    @State private var error = ""

    var body: some View {
        ScrollViewReader { proxy in
            List {
                Section("Imports and dependents") {
                    ForEach(edges.filter { $0.from == path || $0.to == path }) { edge in
                        Text(edge.from == path ? "→ " + edge.to : "← " + edge.from)
                    }
                }
                if !error.isEmpty { Text(error) }
                ForEach(lines.indices, id: \.self) { i in
                    Text(String(i+1) + "  " + lines[i]).font(.system(.caption, design: .monospaced))
                        .textSelection(.enabled).id(i)
                        .listRowBackground(i+1 == line ? Color.cyan.opacity(0.2) : Color.clear)
                }
            }.onChange(of: lines.count) { _, _ in proxy.scrollTo(line-1, anchor: .center) }
        }.navigationTitle(path).navigationBarTitleDisplayMode(.inline)
        .task {
            do {
                let result: Detail = try await client.request(repo.id + "/files", query: [.init(name:"path",value:path)])
                lines = (result.file.content ?? "").components(separatedBy: "\n")
            } catch { self.error = "Could not open source." }
        }
    }
}
