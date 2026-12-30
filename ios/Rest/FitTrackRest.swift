import ActivityKit
import SwiftUI
import WidgetKit
import AppIntents

private let orange = Color(red: 1, green: 0.48, blue: 0.10)
private let ink = Color(red: 0.062, green: 0.066, blue: 0.078)
private typealias RestContext = ActivityViewContext<RestAttributes>

private struct Clock: View {
    let context: RestContext
    var body: some View {
        Group {
            if context.isStale || context.state.end <= Date() {
                Text("Listo")
            } else {
                Text(timerInterval: context.state.start...context.state.end, countsDown: true, showsHours: false)
            }
        }
        .fontDesign(.rounded).fontWeight(.bold).monospacedDigit()
        .lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(orange)
    }
}

private struct Controls: View {
    let context: RestContext
    var body: some View {
        if context.isStale || context.state.end <= Date() {
            Label("Continúa en FitTrack", systemImage: "checkmark.circle.fill")
                .font(.subheadline.bold()).foregroundStyle(.white)
        } else {
            HStack(spacing: 12) {
                Button(intent: ChangeRestIntent(key: context.attributes.key, extend: true)) {
                    Label("15 s", systemImage: "plus").frame(maxWidth: .infinity)
                }.tint(orange).foregroundStyle(.black).accessibilityLabel("Añadir 15 segundos")
                Button(intent: ChangeRestIntent(key: context.attributes.key, extend: false)) {
                    Label("Saltar", systemImage: "forward.end.fill").frame(maxWidth: .infinity)
                }.tint(.white.opacity(0.16)).foregroundStyle(.white)
            }.buttonStyle(.borderedProminent).buttonBorderShape(.capsule).font(.subheadline.bold())
        }
    }
}

private struct Brand: View {
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: "timer").foregroundStyle(orange)
            Text("FITTRACK").bold().italic().foregroundStyle(.white)
            Text("PR").bold().italic().foregroundStyle(orange)
        }.font(.caption)
    }
}

@main
struct FitTrackRest: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RestAttributes.self) { context in
            VStack(spacing: 8) {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Brand()
                        Text("Descanso").font(.headline).foregroundStyle(.white)
                    }
                    Spacer()
                    Clock(context: context).font(.system(size: 40)).frame(width: 134, alignment: .trailing)
                        .multilineTextAlignment(.trailing)
                }
                Controls(context: context)
            }.padding(.horizontal, 18).padding(.vertical, 12)
                .activityBackgroundTint(ink).activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 4) {
                        Brand()
                        Text("Descanso").font(.headline)
                    }.padding(.leading, 6)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Clock(context: context).font(.title).frame(width: 100)
                        .multilineTextAlignment(.trailing).padding(.trailing, 6)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Controls(context: context).padding(.top, 4)
                }
            } compactLeading: {
                Image(systemName: "timer").foregroundStyle(orange)
            } compactTrailing: {
                Clock(context: context).font(.subheadline).frame(width: 52).multilineTextAlignment(.trailing)
            } minimal: {
                Image(systemName: context.isStale ? "checkmark" : "timer").foregroundStyle(orange)
            }.keylineTint(orange)
        }
    }
}
