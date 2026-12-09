"""MoonBoardRNN's 2016 scrape (a pickle of plain dicts) as JSON, read without running any code in it.

Usage: python3 -I tools/calibrate/moonboard_to_json.py <scrape file> <out.json>
"""
import json
import pickle
import sys


KEPT = ("start", "mid", "end", "grade", "user_grade", "repeats", "is_benchmark")


class PlainDataOnly(pickle.Unpickler):
    """Refuses every class or function a pickle names, so loading it cannot run code."""

    def find_class(self, module, name):
        raise pickle.UnpicklingError(f"refused {module}.{name}: only plain data is read")


def main(source: str, target: str) -> None:
    with open(source, "rb") as handle:
        problems = PlainDataOnly(handle).load()
    # Setter names and cities are personal data the fit does not need; only these fields are kept
    # BetaMove hand sequences are plain lists and pass through whole
    kept = {key: {field: problem[field] for field in KEPT} if isinstance(problem, dict) else problem for key, problem in problems.items()}
    with open(target, "w") as handle:
        json.dump(kept, handle)
    print(f"{len(problems)} problems -> {target}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
