import pandas as pd
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB

# Sample dataset (1 = phishing, 0 = legitimate)
data = {
    "text": [
        "Congratulation! You've won a lottery. Click here to claim.",
        "Your invoice from our recent purchase is attached.",
        "Urgent: Verify your account immediately!",
        "Hello! Just checking in to see how you're doing.",
        "Important: update your payment information.",
        "Meet your new colleague at the office.",
    ],
    "label": [1, 0, 1, 0, 1, 0],
}

# Create DataFrame
df = pd.DataFrame(data)
print("Dataset:")
print(df)

# Split into features (X) and labels (y)
X = df["text"]
y = df["label"]

# Train-test split (20% test data)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

# Convert text into numerical word-frequency features
vectorizer = CountVectorizer()
X_train_vectorized = vectorizer.fit_transform(X_train)
X_test_vectorized = vectorizer.transform(X_test)

# Initialize and train Multinomial Naive Bayes model
model = MultinomialNB()
model.fit(X_train_vectorized, y_train)

# Predict on test set
y_pred = model.predict(X_test_vectorized)

# Evaluate model
accuracy = accuracy_score(y_test, y_pred)
report = classification_report(y_test, y_pred)

print(f"\nAccuracy: {accuracy}")
print("\nClassification Report:")
print(report)