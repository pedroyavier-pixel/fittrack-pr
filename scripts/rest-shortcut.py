"""Crea el archivo de entrada para 'shortcuts sign --mode anyone' en macOS.
No usa cuentas, URL de retorno ni información del entrenamiento.
"""
import plistlib
from pathlib import Path

target = Path(".qa/FitTrack Descanso.shortcut")
target.parent.mkdir(exist_ok=True)
shortcut = {
    "WFWorkflowName": "FitTrack Descanso",
    "WFWorkflowIcon": {
        "WFWorkflowIconGlyphNumber": 59771,
        "WFWorkflowIconStartColor": 4271458815,
    },
    "WFWorkflowTypes": [],
    "WFWorkflowImportQuestions": [],
    "WFWorkflowInputContentItemClasses": ["WFStringContentItem", "WFNumberContentItem"],
    "WFWorkflowActions": [
        {
            "WFWorkflowActionIdentifier": "is.workflow.actions.timer.start",
            "WFWorkflowActionParameters": {
                "WFDuration": {
                    "WFSerializationType": "WFQuantityFieldValue",
                    "Value": {"Unit": "s", "Magnitude": {"Type": "ExtensionInput"}},
                },
            },
        }
    ],
}

target.write_bytes(plistlib.dumps(shortcut, fmt=plistlib.FMT_BINARY))
